package org.itorerolink.api.activities;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.Year;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/activities")
public class ActivitiesController {
    private static final Set<String> EVENT_STATUSES = Set.of(
        "PLANNED", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"
    );
    private static final Set<String> REGISTRATION_STATUSES = Set.of(
        "REGISTERED", "CONFIRMED", "WAITLISTED", "CANCELLED"
    );
    private static final Set<String> PERSON_TYPES = Set.of("MEMBER", "VISITOR");

    private static final RowMapper<ActivityRecord> ACTIVITY_MAPPER = (rs, row) -> new ActivityRecord(
        rs.getObject("id", UUID.class), rs.getString("event_code"), rs.getString("name"),
        rs.getString("event_type"), rs.getString("description"),
        rs.getTimestamp("starts_at").toInstant().toString(),
        rs.getTimestamp("ends_at") == null ? null : rs.getTimestamp("ends_at").toInstant().toString(),
        rs.getString("location"), rs.getObject("organizer_id", UUID.class),
        rs.getString("organizer_name"), rs.getObject("ministry_id", UUID.class),
        rs.getString("ministry_name"), rs.getObject("capacity", Integer.class),
        rs.getBigDecimal("budget_amount"), rs.getString("status"),
        rs.getTimestamp("registration_opens_at") == null ? null : rs.getTimestamp("registration_opens_at").toInstant().toString(),
        rs.getTimestamp("registration_closes_at") == null ? null : rs.getTimestamp("registration_closes_at").toInstant().toString(),
        rs.getInt("participant_count"), rs.getInt("confirmed_count"), rs.getInt("waitlist_count")
    );

    private final JdbcTemplate jdbc;

    public ActivitiesController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/summary")
    ActivitySummary summary() {
        ActivitySummary eventSummary = jdbc.queryForObject("""
            SELECT count(*) AS total,
                   count(*) FILTER (WHERE starts_at >= now()
                       AND status IN ('PLANNED','CONFIRMED')) AS upcoming,
                   count(*) FILTER (WHERE status = 'IN_PROGRESS') AS in_progress,
                   count(*) FILTER (WHERE status = 'COMPLETED') AS completed,
                   COALESCE(sum(budget_amount), 0) AS planned_budget
            FROM church_events
            """, (rs, row) -> new ActivitySummary(
            rs.getLong("total"), rs.getLong("upcoming"), rs.getLong("in_progress"),
            rs.getLong("completed"), rs.getBigDecimal("planned_budget"),
            0, 0
        ));
        RegistrationTotals registrations = jdbc.queryForObject("""
            SELECT count(*) FILTER (WHERE registration_status IN ('REGISTERED','CONFIRMED')) AS registered,
                   count(*) FILTER (WHERE registration_status = 'WAITLISTED') AS waitlisted
            FROM event_participants
            """, (rs, row) -> new RegistrationTotals(rs.getLong("registered"), rs.getLong("waitlisted")));
        return new ActivitySummary(
            eventSummary.totalEvents(), eventSummary.upcoming(), eventSummary.inProgress(),
            eventSummary.completed(), eventSummary.plannedBudget(),
            registrations == null ? 0 : registrations.registered(),
            registrations == null ? 0 : registrations.waitlisted()
        );
    }

    @GetMapping("/events")
    ActivityPage list(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "") String type,
        @RequestParam(defaultValue = "") String ministryId,
        @RequestParam(required = false) LocalDate from,
        @RequestParam(required = false) LocalDate to,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        validatePage(page, size);
        String statusFilter = normalizeFilter(status, EVENT_STATUSES, "Activity status");
        UUID ministryFilter = parseUuid(ministryId, "Ministry");
        validateDateRange(from, to);
        String term = "%" + search.trim() + "%";
        String typeFilter = type.isBlank() ? null : type.trim();
        String filter = """
            FROM church_events e
            LEFT JOIN members organizer ON organizer.id = e.organizer_id
            LEFT JOIN ministries ministry ON ministry.id = e.ministry_id
            LEFT JOIN event_participants p ON p.event_id = e.id
            WHERE (CAST(? AS varchar) IS NULL OR e.status = ?)
              AND (CAST(? AS varchar) IS NULL OR e.event_type = ?)
              AND (CAST(? AS uuid) IS NULL OR e.ministry_id = ?)
              AND (? = '%%' OR e.name ILIKE ? OR e.event_code ILIKE ?
                   OR COALESCE(e.event_type, '') ILIKE ? OR COALESCE(e.location, '') ILIKE ?
                   OR COALESCE(ministry.name, '') ILIKE ?
                   OR COALESCE(concat_ws(' ', organizer.first_name, organizer.last_name), '') ILIKE ?)
              AND (CAST(? AS date) IS NULL OR e.starts_at >= CAST(? AS date))
              AND (CAST(? AS date) IS NULL OR e.starts_at < CAST(? AS date) + INTERVAL '1 day')
            """;
        Object[] filterArgs = filterArgs(statusFilter, typeFilter, ministryFilter, term, from, to);
        Long total = jdbc.queryForObject("SELECT count(DISTINCT e.id) " + filter, Long.class, filterArgs);
        List<ActivityRecord> activities = jdbc.query("""
            SELECT e.id, e.event_code, e.name, e.event_type, e.description, e.starts_at, e.ends_at,
                   e.location, e.organizer_id,
                   NULLIF(concat_ws(' ', organizer.first_name, organizer.middle_name, organizer.last_name), '') AS organizer_name,
                   e.ministry_id, ministry.name AS ministry_name, e.capacity, e.budget_amount, e.status,
                   e.registration_opens_at, e.registration_closes_at,
                   count(p.event_id) FILTER (WHERE p.registration_status IN ('REGISTERED','CONFIRMED')) AS participant_count,
                   count(p.event_id) FILTER (WHERE p.registration_status = 'CONFIRMED') AS confirmed_count,
                   count(p.event_id) FILTER (WHERE p.registration_status = 'WAITLISTED') AS waitlist_count
            """ + filter + """
            GROUP BY e.id, organizer.id, ministry.id
            ORDER BY e.starts_at DESC, e.name
            LIMIT ? OFFSET ?
            """, ACTIVITY_MAPPER, append(filterArgs, size, (long) page * size));
        long count = total == null ? 0 : total;
        return new ActivityPage(activities, count, (int) Math.ceil((double) count / size), page, size);
    }

    @GetMapping("/events/{id}")
    ActivityDetail detail(@PathVariable UUID id) {
        ActivityRecord activity = findActivity(id);
        List<ActivityParticipant> participants = jdbc.query("""
            SELECT p.member_id, p.visitor_id,
                   COALESCE(member.member_number, visitor.visitor_number) AS person_number,
                   COALESCE(NULLIF(concat_ws(' ', member.first_name, member.middle_name, member.last_name), ''),
                            NULLIF(concat_ws(' ', visitor.first_name, visitor.last_name), '')) AS person_name,
                   CASE WHEN p.member_id IS NOT NULL THEN 'MEMBER' ELSE 'VISITOR' END AS person_type,
                   p.role, p.registration_status, p.registered_at
            FROM event_participants p
            LEFT JOIN members member ON member.id = p.member_id
            LEFT JOIN visitors visitor ON visitor.id = p.visitor_id
            WHERE p.event_id = ?
            ORDER BY CASE p.registration_status
                        WHEN 'REGISTERED' THEN 0 WHEN 'CONFIRMED' THEN 1
                        WHEN 'WAITLISTED' THEN 2 ELSE 3 END,
                     p.registered_at, person_name
            """, (rs, row) -> new ActivityParticipant(
            rs.getObject("member_id", UUID.class), rs.getObject("visitor_id", UUID.class),
            rs.getString("person_number"), rs.getString("person_name"), rs.getString("person_type"),
            rs.getString("role"), rs.getString("registration_status"),
            rs.getTimestamp("registered_at").toInstant().toString()
        ), id);
        return new ActivityDetail(activity, participants);
    }

    @PostMapping("/events")
    @Transactional
    ActivityRecord create(
        @Valid @RequestBody ActivityInput input,
        Authentication authentication
    ) {
        validateActivity(input);
        if (input.organizerId() != null) requireMember(input.organizerId());
        if (input.ministryId() != null) requireMinistry(input.ministryId());
        UUID id = UUID.randomUUID();
        UUID actor = actorId(authentication);
        String code = "EVT-" + Year.now() + "-" + id.toString().substring(0, 8).toUpperCase(Locale.ROOT);
        jdbc.update("""
            INSERT INTO church_events (
                id, event_code, name, event_type, description, starts_at, ends_at, location,
                organizer_id, ministry_id, capacity, budget_amount, status,
                registration_opens_at, registration_closes_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, code, input.name().trim(), clean(input.eventType()), clean(input.description()),
            timestamp(input.startsAt()), timestamp(input.endsAt()), clean(input.location()),
            input.organizerId(), input.ministryId(), input.capacity(), input.budgetAmount(),
            normalizeValue(input.status(), "PLANNED", EVENT_STATUSES, "Activity status"),
            timestamp(input.registrationOpensAt()), timestamp(input.registrationClosesAt()));
        audit(actor, "ACTIVITY_CREATED", id, "Created activity " + input.name().trim());
        return findActivity(id);
    }

    @PutMapping("/events/{id}")
    @Transactional
    ActivityRecord update(
        @PathVariable UUID id,
        @Valid @RequestBody ActivityInput input,
        Authentication authentication
    ) {
        findActivity(id);
        validateActivity(input);
        if (input.organizerId() != null) requireMember(input.organizerId());
        if (input.ministryId() != null) requireMinistry(input.ministryId());
        String status = normalizeValue(input.status(), null, EVENT_STATUSES, "Activity status");
        if (input.capacity() != null) {
            Integer activeParticipants = jdbc.queryForObject("""
                SELECT count(*) FROM event_participants
                WHERE event_id = ? AND registration_status IN ('REGISTERED','CONFIRMED')
                """, Integer.class, id);
            if (activeParticipants != null && activeParticipants > input.capacity()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Capacity cannot be lower than the number of registered participants.");
            }
        }
        jdbc.update("""
            UPDATE church_events
            SET name = ?, event_type = ?, description = ?, starts_at = ?, ends_at = ?,
                location = ?, organizer_id = ?, ministry_id = ?, capacity = ?, budget_amount = ?,
                status = ?, registration_opens_at = ?, registration_closes_at = ?
            WHERE id = ?
            """, input.name().trim(), clean(input.eventType()), clean(input.description()),
            timestamp(input.startsAt()), timestamp(input.endsAt()), clean(input.location()),
            input.organizerId(), input.ministryId(), input.capacity(), input.budgetAmount(),
            status, timestamp(input.registrationOpensAt()), timestamp(input.registrationClosesAt()), id);
        if (!"CANCELLED".equals(status) && !"COMPLETED".equals(status)) {
            promoteWaitlisted(id, input.capacity());
        }
        audit(actorId(authentication), "ACTIVITY_UPDATED", id, "Updated activity " + input.name().trim());
        return findActivity(id);
    }

    @PostMapping("/events/{id}/participants")
    @Transactional
    ActivityParticipant addParticipant(
        @PathVariable UUID id,
        @Valid @RequestBody ParticipantInput input,
        Authentication authentication
    ) {
        ActivityRecord activity = findActivity(id);
        requireOnePerson(input.memberId(), input.visitorId());
        if (input.memberId() != null) requireMember(input.memberId());
        if (input.visitorId() != null) requireVisitor(input.visitorId());
        validateRegistrationOpen(activity);
        String status = normalizeValue(input.registrationStatus(), "REGISTERED",
            REGISTRATION_STATUSES, "Registration status");
        if ("CANCELLED".equals(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "A new activity registration cannot start as cancelled.");
        }
        Integer duplicate = jdbc.queryForObject("""
            SELECT count(*) FROM event_participants
            WHERE event_id = ? AND ((? IS NOT NULL AND member_id = ?) OR (? IS NOT NULL AND visitor_id = ?))
            """, Integer.class, id, input.memberId(), input.memberId(), input.visitorId(), input.visitorId());
        if (duplicate != null && duplicate > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This person is already registered for the activity.");
        }
        status = applyCapacity(id, activity.capacity(), status);
        jdbc.update("""
            INSERT INTO event_participants (event_id, member_id, visitor_id, role, registration_status)
            VALUES (?, ?, ?, ?, ?)
            """, id, input.memberId(), input.visitorId(), clean(input.role()), status);
        audit(actorId(authentication), "ACTIVITY_PARTICIPANT_ADDED", id,
            "Added " + (input.memberId() != null ? "member" : "visitor") + " registration");
        return findParticipant(id, input.memberId(), input.visitorId());
    }

    @PatchMapping("/events/{id}/participants/{type}/{personId}")
    @Transactional
    ActivityParticipant updateParticipant(
        @PathVariable UUID id,
        @PathVariable String type,
        @PathVariable UUID personId,
        @Valid @RequestBody ParticipantUpdateInput input,
        Authentication authentication
    ) {
        ActivityRecord activity = findActivity(id);
        String personType = normalizeValue(type, PERSON_TYPES, "Participant type");
        String status = normalizeValue(input.registrationStatus(), REGISTRATION_STATUSES, "Registration status");
        UUID memberId = "MEMBER".equals(personType) ? personId : null;
        UUID visitorId = "VISITOR".equals(personType) ? personId : null;
        findParticipant(id, memberId, visitorId);
        if (Set.of("REGISTERED", "CONFIRMED").contains(status) && activity.capacity() != null) {
            Integer occupiedByOthers = jdbc.queryForObject("""
                SELECT count(*) FROM event_participants
                WHERE event_id = ? AND registration_status IN ('REGISTERED','CONFIRMED')
                  AND NOT ((? = 'MEMBER' AND member_id = ?) OR (? = 'VISITOR' AND visitor_id = ?))
                """, Integer.class, id, personType, personId, personType, personId);
            if (occupiedByOthers != null && occupiedByOthers >= activity.capacity()) status = "WAITLISTED";
        }
        jdbc.update("""
            UPDATE event_participants
            SET role = ?, registration_status = ?
            WHERE event_id = ?
              AND ((? = 'MEMBER' AND member_id = ?) OR (? = 'VISITOR' AND visitor_id = ?))
            """, clean(input.role()), status, id, personType, personId, personType, personId);
        if ("CANCELLED".equals(status) && !"CANCELLED".equals(activity.status())
            && !"COMPLETED".equals(activity.status())) {
            promoteWaitlisted(id, activity.capacity());
        }
        audit(actorId(authentication), "ACTIVITY_PARTICIPANT_UPDATED", id,
            "Updated " + personType.toLowerCase(Locale.ROOT) + " registration to " + status);
        return findParticipant(id, memberId, visitorId);
    }

    @GetMapping("/people")
    List<ActivityPerson> people(
        @RequestParam(defaultValue = "MEMBER") String type,
        @RequestParam String search
    ) {
        String personType = normalizeValue(type, PERSON_TYPES, "Person type");
        String normalized = search.trim();
        if (normalized.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter at least two characters to search.");
        }
        String term = "%" + normalized + "%";
        String sql = "MEMBER".equals(personType) ? """
            SELECT id, member_number AS person_number,
                   NULLIF(concat_ws(' ', first_name, middle_name, last_name), '') AS person_name
            FROM members
            WHERE archived_at IS NULL AND status = 'ACTIVE'
              AND (first_name ILIKE ? OR middle_name ILIKE ? OR last_name ILIKE ? OR member_number ILIKE ?)
            ORDER BY last_name, first_name LIMIT 25
            """ : """
            SELECT id, visitor_number AS person_number,
                   NULLIF(concat_ws(' ', first_name, last_name), '') AS person_name
            FROM visitors
            WHERE first_name ILIKE ? OR last_name ILIKE ? OR visitor_number ILIKE ? OR phone ILIKE ?
            ORDER BY last_name, first_name LIMIT 25
            """;
        return jdbc.query(sql, (rs, row) -> new ActivityPerson(
            rs.getObject("id", UUID.class), rs.getString("person_number"), rs.getString("person_name"), personType
        ), term, term, term, term);
    }

    @GetMapping("/ministries")
    List<ActivityMinistry> ministries() {
        return jdbc.query("""
            SELECT id, code, name FROM ministries
            WHERE status = 'ACTIVE'
            ORDER BY name
            """, (rs, row) -> new ActivityMinistry(
            rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("name")
        ));
    }

    @GetMapping("/reports")
    ActivityReports reports(
        @RequestParam(required = false) LocalDate from,
        @RequestParam(required = false) LocalDate to
    ) {
        validateDateRange(from, to);
        String where = """
            WHERE (CAST(? AS date) IS NULL OR e.starts_at >= CAST(? AS date))
              AND (CAST(? AS date) IS NULL OR e.starts_at < CAST(? AS date) + INTERVAL '1 day')
            """;
        Object[] args = { from, from, to, to };
        ActivityReportTotals totals = jdbc.queryForObject("""
            SELECT count(DISTINCT e.id) AS event_count,
                   count(p.event_id) FILTER (WHERE p.registration_status IN ('REGISTERED','CONFIRMED')) AS registrations,
                   count(p.event_id) FILTER (WHERE p.registration_status = 'WAITLISTED') AS waitlisted
            FROM church_events e
            LEFT JOIN event_participants p ON p.event_id = e.id
            """ + where, (rs, row) -> new ActivityReportTotals(
            rs.getLong("event_count"), rs.getLong("registrations"), rs.getLong("waitlisted")
        ), args);
        List<ActivityCount> byStatus = jdbc.query("""
            SELECT e.status AS label, count(*) AS count
            FROM church_events e
            """ + where + " GROUP BY e.status ORDER BY e.status",
            (rs, row) -> new ActivityCount(rs.getString("label"), rs.getLong("count")), args);
        List<ActivityCount> byType = jdbc.query("""
            SELECT COALESCE(NULLIF(e.event_type, ''), 'Uncategorized') AS label, count(*) AS count
            FROM church_events e
            """ + where + " GROUP BY COALESCE(NULLIF(e.event_type, ''), 'Uncategorized') ORDER BY count DESC, label",
            (rs, row) -> new ActivityCount(rs.getString("label"), rs.getLong("count")), args);
        List<ActivityMonth> byMonth = jdbc.query("""
            SELECT to_char(e.starts_at, 'YYYY-MM') AS month, count(DISTINCT e.id) AS event_count,
                   count(p.event_id) FILTER (WHERE p.registration_status IN ('REGISTERED','CONFIRMED')) AS registrations
            FROM church_events e
            LEFT JOIN event_participants p ON p.event_id = e.id
            """ + where + """
            GROUP BY to_char(e.starts_at, 'YYYY-MM')
            ORDER BY month
            """, (rs, row) -> new ActivityMonth(
            rs.getString("month"), rs.getLong("event_count"), rs.getLong("registrations")
        ), args);
        return new ActivityReports(
            totals == null ? 0 : totals.events(),
            totals == null ? 0 : totals.registrations(),
            totals == null ? 0 : totals.waitlisted(),
            byStatus, byType, byMonth
        );
    }

    private ActivityRecord findActivity(UUID id) {
        List<ActivityRecord> rows = jdbc.query("""
            SELECT e.id, e.event_code, e.name, e.event_type, e.description, e.starts_at, e.ends_at,
                   e.location, e.organizer_id,
                   NULLIF(concat_ws(' ', organizer.first_name, organizer.middle_name, organizer.last_name), '') AS organizer_name,
                   e.ministry_id, ministry.name AS ministry_name, e.capacity, e.budget_amount, e.status,
                   e.registration_opens_at, e.registration_closes_at,
                   count(p.event_id) FILTER (WHERE p.registration_status IN ('REGISTERED','CONFIRMED')) AS participant_count,
                   count(p.event_id) FILTER (WHERE p.registration_status = 'CONFIRMED') AS confirmed_count,
                   count(p.event_id) FILTER (WHERE p.registration_status = 'WAITLISTED') AS waitlist_count
            FROM church_events e
            LEFT JOIN members organizer ON organizer.id = e.organizer_id
            LEFT JOIN ministries ministry ON ministry.id = e.ministry_id
            LEFT JOIN event_participants p ON p.event_id = e.id
            WHERE e.id = ?
            GROUP BY e.id, organizer.id, ministry.id
            """, ACTIVITY_MAPPER, id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity was not found.");
        return rows.get(0);
    }

    private ActivityParticipant findParticipant(UUID eventId, UUID memberId, UUID visitorId) {
        List<ActivityParticipant> rows = jdbc.query("""
            SELECT p.member_id, p.visitor_id,
                   COALESCE(member.member_number, visitor.visitor_number) AS person_number,
                   COALESCE(NULLIF(concat_ws(' ', member.first_name, member.middle_name, member.last_name), ''),
                            NULLIF(concat_ws(' ', visitor.first_name, visitor.last_name), '')) AS person_name,
                   CASE WHEN p.member_id IS NOT NULL THEN 'MEMBER' ELSE 'VISITOR' END AS person_type,
                   p.role, p.registration_status, p.registered_at
            FROM event_participants p
            LEFT JOIN members member ON member.id = p.member_id
            LEFT JOIN visitors visitor ON visitor.id = p.visitor_id
            WHERE p.event_id = ?
              AND ((? IS NOT NULL AND p.member_id = ?) OR (? IS NOT NULL AND p.visitor_id = ?))
            """, (rs, row) -> new ActivityParticipant(
            rs.getObject("member_id", UUID.class), rs.getObject("visitor_id", UUID.class),
            rs.getString("person_number"), rs.getString("person_name"), rs.getString("person_type"),
            rs.getString("role"), rs.getString("registration_status"),
            rs.getTimestamp("registered_at").toInstant().toString()
        ), eventId, memberId, memberId, visitorId, visitorId);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity participant was not found.");
        return rows.get(0);
    }

    private String applyCapacity(UUID eventId, Integer capacity, String status) {
        if (capacity == null || !Set.of("REGISTERED", "CONFIRMED").contains(status)) return status;
        Integer active = jdbc.queryForObject("""
            SELECT count(*) FROM event_participants
            WHERE event_id = ? AND registration_status IN ('REGISTERED','CONFIRMED')
            """, Integer.class, eventId);
        return active != null && active >= capacity ? "WAITLISTED" : status;
    }

    private void promoteWaitlisted(UUID eventId, Integer capacity) {
        while (true) {
            Integer active = jdbc.queryForObject("""
                SELECT count(*) FROM event_participants
                WHERE event_id = ? AND registration_status IN ('REGISTERED','CONFIRMED')
                """, Integer.class, eventId);
            if (active == null || (capacity != null && active >= capacity)) return;
            List<WaitlistedParticipant> waiting = jdbc.query("""
                SELECT member_id, visitor_id
                FROM event_participants
                WHERE event_id = ? AND registration_status = 'WAITLISTED'
                ORDER BY registered_at
                LIMIT 1
                """, (rs, row) -> new WaitlistedParticipant(
                rs.getObject("member_id", UUID.class), rs.getObject("visitor_id", UUID.class)
            ), eventId);
            if (waiting.isEmpty()) return;
            WaitlistedParticipant next = waiting.get(0);
            jdbc.update("""
                UPDATE event_participants SET registration_status = 'REGISTERED'
                WHERE event_id = ? AND
                      ((? IS NOT NULL AND member_id = ?) OR (? IS NOT NULL AND visitor_id = ?))
                """, eventId, next.memberId(), next.memberId(), next.visitorId(), next.visitorId());
        }
    }

    private void validateRegistrationOpen(ActivityRecord activity) {
        OffsetDateTime now = OffsetDateTime.now();
        if (!Set.of("PLANNED", "CONFIRMED").contains(activity.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Registration is not open for this activity.");
        }
        if (OffsetDateTime.parse(activity.startsAt()).isBefore(now)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Registration is closed because the activity has started.");
        }
        if (activity.registrationOpensAt() != null && OffsetDateTime.parse(activity.registrationOpensAt()).isAfter(now)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Registration has not opened yet.");
        }
        if (activity.registrationClosesAt() != null && OffsetDateTime.parse(activity.registrationClosesAt()).isBefore(now)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The registration window has closed.");
        }
    }

    private void validateActivity(ActivityInput input) {
        if (input.endsAt() != null && !input.endsAt().isAfter(input.startsAt())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity end time must be after its start time.");
        }
        if (input.registrationOpensAt() != null && !input.registrationOpensAt().isBefore(input.startsAt())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Registration must open before the activity starts.");
        }
        if (input.registrationClosesAt() != null && !input.registrationClosesAt().isBefore(input.startsAt())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Registration must close before the activity starts.");
        }
        if (input.registrationOpensAt() != null && input.registrationClosesAt() != null
            && input.registrationClosesAt().isBefore(input.registrationOpensAt())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Registration close time must be after open time.");
        }
        if (input.capacity() != null && input.capacity() < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Capacity must be a positive number.");
        }
        if (input.budgetAmount() != null && input.budgetAmount().signum() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Budget cannot be negative.");
        }
    }

    private void requireOnePerson(UUID memberId, UUID visitorId) {
        if ((memberId == null) == (visitorId == null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose exactly one existing member or visitor.");
        }
    }

    private void requireMember(UUID id) {
        Integer count = jdbc.queryForObject("""
            SELECT count(*) FROM members WHERE id = ? AND archived_at IS NULL AND status = 'ACTIVE'
            """, Integer.class, id);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected active member was not found.");
        }
    }

    private void requireVisitor(UUID id) {
        Integer count = jdbc.queryForObject("SELECT count(*) FROM visitors WHERE id = ?", Integer.class, id);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected visitor was not found.");
        }
    }

    private void requireMinistry(UUID id) {
        Integer count = jdbc.queryForObject("SELECT count(*) FROM ministries WHERE id = ?", Integer.class, id);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected ministry was not found.");
        }
    }

    private UUID actorId(Authentication authentication) {
        return jdbc.query(
            "SELECT id FROM app_users WHERE lower(email) = lower(?)",
            rs -> rs.next() ? rs.getObject(1, UUID.class) : null, authentication.getName());
    }

    private void audit(UUID actor, String action, UUID entityId, String summary) {
        jdbc.update("""
            INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
            VALUES (?, ?, 'ACTIVITY', ?, jsonb_build_object('summary', ?))
            """, actor, action, entityId, summary);
    }

    private static Object[] filterArgs(
        String status, String type, UUID ministryId, String term, LocalDate from, LocalDate to
    ) {
        return new Object[] {
            status, status, type, type, ministryId, ministryId,
            term, term, term, term, term, term, term,
            from, from, to, to
        };
    }

    private static Object[] append(Object[] values, Object... extra) {
        Object[] combined = new Object[values.length + extra.length];
        System.arraycopy(values, 0, combined, 0, values.length);
        System.arraycopy(extra, 0, combined, values.length, extra.length);
        return combined;
    }

    private static Object timestamp(OffsetDateTime value) {
        return value == null ? null : Timestamp.from(value.toInstant());
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String normalizeValue(String value, Set<String> allowed, String label) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is required.");
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is not valid.");
        }
        return normalized;
    }

    private static String normalizeValue(String value, String fallback, Set<String> allowed, String label) {
        return normalizeValue(value == null || value.isBlank() ? fallback : value, allowed, label);
    }

    private static String normalizeFilter(String value, Set<String> allowed, String label) {
        return value == null || value.isBlank() ? null : normalizeValue(value, allowed, label);
    }

    private static UUID parseUuid(String value, String label) {
        if (value == null || value.isBlank()) return null;
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " identifier is not valid.");
        }
    }

    private static void validateDateRange(LocalDate from, LocalDate to) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "End date must be on or after start date.");
        }
    }

    private static void validatePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Page must be non-negative and size must be between 1 and 100.");
        }
    }

    public record ActivitySummary(
        long totalEvents, long upcoming, long inProgress, long completed,
        BigDecimal plannedBudget, long registrations, long waitlisted
    ) {}
    public record ActivityPage(List<ActivityRecord> content, long totalElements, int totalPages, int number, int size) {}
    public record ActivityDetail(ActivityRecord activity, List<ActivityParticipant> participants) {}
    public record ActivityRecord(
        UUID id, String eventCode, String name, String eventType, String description,
        String startsAt, String endsAt, String location, UUID organizerId, String organizerName,
        UUID ministryId, String ministryName, Integer capacity, BigDecimal budgetAmount, String status,
        String registrationOpensAt, String registrationClosesAt,
        int participantCount, int confirmedCount, int waitlistCount
    ) {}
    public record ActivityParticipant(
        UUID memberId, UUID visitorId, String personNumber, String personName, String personType,
        String role, String registrationStatus, String registeredAt
    ) {}
    public record ActivityInput(
        @NotBlank @Size(max = 180) String name,
        @Size(max = 60) String eventType,
        @Size(max = 5000) String description,
        @NotNull OffsetDateTime startsAt,
        OffsetDateTime endsAt,
        @Size(max = 180) String location,
        UUID organizerId,
        UUID ministryId,
        @Positive Integer capacity,
        @DecimalMin("0.0") BigDecimal budgetAmount,
        String status,
        OffsetDateTime registrationOpensAt,
        OffsetDateTime registrationClosesAt
    ) {}
    public record ParticipantInput(
        UUID memberId, UUID visitorId, @Size(max = 80) String role, String registrationStatus
    ) {}
    public record ParticipantUpdateInput(
        @Size(max = 80) String role, @NotBlank String registrationStatus
    ) {}
    public record ActivityPerson(UUID id, String number, String name, String type) {}
    public record ActivityMinistry(UUID id, String code, String name) {}
    public record ActivityReports(
        long totalEvents, long registrations, long waitlisted,
        List<ActivityCount> byStatus, List<ActivityCount> byType, List<ActivityMonth> byMonth
    ) {}
    public record ActivityCount(String label, long count) {}
    public record ActivityMonth(String month, long events, long registrations) {}
    private record RegistrationTotals(long registered, long waitlisted) {}
    private record ActivityReportTotals(long events, long registrations, long waitlisted) {}
    private record WaitlistedParticipant(UUID memberId, UUID visitorId) {}
}
