package org.itorerolink.api.visitors;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Date;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.Year;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/visitors")
public class VisitorsController {
    private static final Set<String> FOLLOWUP_STATUSES = Set.of(
        "NEW", "CONTACTED", "SCHEDULED", "COMPLETED", "NO_RESPONSE", "DECLINED",
        "CONVERTED", "CONSENT_WITHDRAWN"
    );
    private static final Set<String> CONTACT_METHODS = Set.of(
        "PHONE", "EMAIL", "SMS", "WHATSAPP", "IN_PERSON"
    );
    private static final RowMapper<VisitorRecord> VISITOR_MAPPER = (rs, row) -> new VisitorRecord(
        rs.getObject("id", UUID.class), rs.getString("visitor_number"),
        rs.getString("first_name"), rs.getString("last_name"), rs.getString("gender"),
        rs.getString("phone"), rs.getString("email"), rs.getString("district"),
        rs.getObject("first_visit_at", LocalDate.class), rs.getObject("last_visit_at", LocalDate.class),
        rs.getInt("visit_count"), rs.getString("service_attended"),
        rs.getObject("invited_by_member_id", UUID.class), rs.getString("invited_by_name"),
        rs.getObject("followup_assignee_id", UUID.class), rs.getString("assignee_name"),
        rs.getTimestamp("followup_due_at") == null ? null : rs.getTimestamp("followup_due_at").toInstant().toString(),
        rs.getString("followup_status"), (Boolean) rs.getObject("interested_in_joining"),
        rs.getBoolean("contact_consent"), rs.getString("preferred_contact_method"),
        rs.getString("notes"), rs.getObject("converted_member_id", UUID.class),
        rs.getString("converted_member_name")
    );

    private final JdbcTemplate jdbc;

    public VisitorsController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/summary")
    VisitorSummary summary() {
        return new VisitorSummary(
            count("SELECT count(*) FROM visitors"),
            count("SELECT count(*) FROM visitors WHERE converted_member_id IS NOT NULL"),
            count("""
                SELECT count(*) FROM visitors
                WHERE contact_consent = TRUE
                  AND followup_due_at < now()
                  AND followup_status NOT IN ('COMPLETED','DECLINED','CONVERTED','CONSENT_WITHDRAWN')
                """),
            count("SELECT count(*) FROM visitors WHERE contact_consent = FALSE")
        );
    }

    @GetMapping
    VisitorPage list(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "ALL") String due,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        validatePage(page, size);
        String statusFilter = status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
        if (statusFilter != null && !FOLLOWUP_STATUSES.contains(statusFilter)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Visitor follow-up status is not valid.");
        }
        String dueFilter = due.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("ALL", "OVERDUE", "UPCOMING").contains(dueFilter)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Follow-up due filter is not valid.");
        }
        String term = "%" + search.trim() + "%";
        String dueSql = """
            AND (? = 'ALL'
                 OR (? = 'OVERDUE' AND v.followup_due_at < now()
                     AND v.followup_status NOT IN ('COMPLETED','DECLINED','CONVERTED','CONSENT_WITHDRAWN'))
                 OR (? = 'UPCOMING' AND v.followup_due_at >= now()
                     AND v.followup_status NOT IN ('COMPLETED','DECLINED','CONVERTED','CONSENT_WITHDRAWN')))
            """;
        String filter = """
            FROM visitors v
            LEFT JOIN members inviter ON inviter.id = v.invited_by_member_id
            LEFT JOIN members assignee ON assignee.id = v.followup_assignee_id
            LEFT JOIN members converted ON converted.id = v.converted_member_id
            WHERE (CAST(? AS varchar) IS NULL OR v.followup_status = ?)
              AND (? = '%%' OR v.first_name ILIKE ? OR v.last_name ILIKE ?
                   OR v.visitor_number ILIKE ? OR COALESCE(v.phone, '') ILIKE ?
                   OR COALESCE(v.email, '') ILIKE ? OR COALESCE(v.district, '') ILIKE ?)
            """ + dueSql;
        Long total = jdbc.queryForObject("SELECT count(*) " + filter, Long.class,
            statusFilter, statusFilter, term, term, term, term, term, term, term, dueFilter, dueFilter, dueFilter);
        List<VisitorRecord> visitors = jdbc.query("""
            SELECT v.id, v.visitor_number, v.first_name, v.last_name, v.gender, v.phone, v.email,
                   v.district, v.first_visit_at, v.last_visit_at, v.visit_count, v.service_attended,
                   v.invited_by_member_id,
                   NULLIF(concat_ws(' ', inviter.first_name, inviter.last_name), '') AS invited_by_name,
                   v.followup_assignee_id,
                   NULLIF(concat_ws(' ', assignee.first_name, assignee.last_name), '') AS assignee_name,
                   v.followup_due_at, v.followup_status, v.interested_in_joining, v.contact_consent,
                   v.preferred_contact_method, v.notes, v.converted_member_id,
                   NULLIF(concat_ws(' ', converted.first_name, converted.last_name), '') AS converted_member_name
            """ + filter + """
            ORDER BY
              CASE WHEN v.followup_due_at < now()
                    AND v.followup_status NOT IN ('COMPLETED','DECLINED','CONVERTED','CONSENT_WITHDRAWN')
                   THEN 0 ELSE 1 END,
              v.followup_due_at NULLS LAST, v.last_visit_at DESC, v.created_at DESC
            LIMIT ? OFFSET ?
            """, VISITOR_MAPPER, statusFilter, statusFilter, term, term, term, term, term, term, term,
            dueFilter, dueFilter, dueFilter, size, (long) page * size);
        long count = total == null ? 0 : total;
        return new VisitorPage(visitors, count, (int) Math.ceil((double) count / size), page, size);
    }

    @GetMapping("/member-matches")
    List<MemberMatch> memberMatches(@RequestParam String search) {
        String normalized = search.trim();
        if (normalized.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter at least two characters to search members.");
        }
        String term = "%" + normalized + "%";
        return jdbc.query("""
            SELECT id, member_number, first_name, middle_name, last_name
            FROM members
            WHERE archived_at IS NULL
              AND (? = '%%' OR first_name ILIKE ? OR middle_name ILIKE ? OR last_name ILIKE ?
                   OR member_number ILIKE ? OR COALESCE(email, '') ILIKE ? OR COALESCE(phone, '') ILIKE ?)
            ORDER BY last_name, first_name
            LIMIT 25
            """, (rs, row) -> new MemberMatch(
            rs.getObject("id", UUID.class), rs.getString("member_number"),
            rs.getString("first_name"), rs.getString("middle_name"), rs.getString("last_name")
        ), term, term, term, term, term, term, term);
    }

    @GetMapping("/{id}")
    VisitorDetail detail(@PathVariable UUID id) {
        VisitorRecord visitor = findVisitor(id);
        List<VisitorVisit> visits = jdbc.query("""
            SELECT id, visited_at, service_attended, invited_by_member_id,
                   NULLIF(concat_ws(' ', inviter.first_name, inviter.last_name), '') AS invited_by_name,
                   notes
            FROM visitor_visits vv
            LEFT JOIN members inviter ON inviter.id = vv.invited_by_member_id
            WHERE visitor_id = ?
            ORDER BY visited_at DESC, id DESC
            """, (rs, row) -> new VisitorVisit(
            rs.getObject("id", UUID.class), rs.getObject("visited_at", LocalDate.class),
            rs.getString("service_attended"), rs.getObject("invited_by_member_id", UUID.class),
            rs.getString("invited_by_name"), rs.getString("notes")
        ), id);
        List<VisitorContact> contacts = jdbc.query("""
            SELECT f.id, f.contact_at, f.method, f.outcome, f.next_followup_at,
                   f.assigned_to,
                   NULLIF(concat_ws(' ', owner.first_name, owner.last_name), '') AS assigned_to_name
            FROM follow_up_records f
            LEFT JOIN members owner ON owner.id = f.assigned_to
            WHERE f.visitor_id = ?
            ORDER BY f.contact_at DESC NULLS LAST, f.created_at DESC
            """, (rs, row) -> new VisitorContact(
            rs.getObject("id", UUID.class),
            rs.getTimestamp("contact_at") == null ? null : rs.getTimestamp("contact_at").toInstant().toString(),
            rs.getString("method"), rs.getString("outcome"),
            rs.getTimestamp("next_followup_at") == null ? null : rs.getTimestamp("next_followup_at").toInstant().toString(),
            rs.getObject("assigned_to", UUID.class), rs.getString("assigned_to_name")
        ), id);
        return new VisitorDetail(visitor, visits, contacts);
    }

    @PostMapping
    @Transactional
    VisitorRecord create(@Valid @RequestBody VisitorInput input, Authentication authentication) {
        validateContact(input.contactConsent(), input.preferredContactMethod(),
            input.followupAssigneeId(), input.followupDueAt());
        String followupStatus = normalizeStatus(input.followupStatus());
        UUID actor = actorId(authentication);
        UUID id = UUID.randomUUID();
        String number = "VST-" + Year.now() + "-" + id.toString().substring(0, 8).toUpperCase(Locale.ROOT);
        LocalDate firstVisit = input.firstVisitAt() == null ? LocalDate.now() : input.firstVisitAt();
        jdbc.update("""
            INSERT INTO visitors (
                id, visitor_number, first_name, last_name, gender, phone, email, district,
                first_visit_at, last_visit_at, visit_count, service_attended, invited_by_member_id,
                followup_assignee_id, followup_due_at, followup_status, interested_in_joining,
                notes, contact_consent, preferred_contact_method, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, number, input.firstName().trim(), input.lastName().trim(), clean(input.gender()),
            clean(input.phone()), cleanEmail(input.email()), clean(input.district()), Date.valueOf(firstVisit),
            Date.valueOf(firstVisit), clean(input.serviceAttended()), input.invitedByMemberId(),
            input.contactConsent() ? input.followupAssigneeId() : null,
            input.contactConsent() ? input.followupDueAt() : null,
            input.contactConsent() ? followupStatus : "CONSENT_WITHDRAWN",
            input.interestedInJoining(), clean(input.notes()), input.contactConsent(),
            clean(input.preferredContactMethod()), actor);
        jdbc.update("""
            INSERT INTO visitor_visits (visitor_id, visited_at, service_attended, invited_by_member_id, notes)
            VALUES (?, ?, ?, ?, ?)
            """, id, Date.valueOf(firstVisit), clean(input.serviceAttended()), input.invitedByMemberId(), "Initial visit");
        audit(actor, "VISITOR_CREATED", id, "Registered visitor " + number);
        return findVisitor(id);
    }

    @PatchMapping("/{id}")
    @Transactional
    VisitorRecord update(
        @PathVariable UUID id,
        @Valid @RequestBody VisitorUpdateInput input,
        Authentication authentication
    ) {
        VisitorRecord current = findVisitor(id);
        validateContact(input.contactConsent(), input.preferredContactMethod(),
            input.followupAssigneeId(), input.followupDueAt());
        String nextStatus = normalizeStatus(input.followupStatus());
        boolean consentWithdrawn = current.contactConsent() && !input.contactConsent();
        jdbc.update("""
            UPDATE visitors
            SET first_name = ?, last_name = ?, gender = ?, phone = ?, email = ?, district = ?,
                service_attended = ?, invited_by_member_id = ?, followup_assignee_id = ?,
                followup_due_at = ?, followup_status = ?, interested_in_joining = ?,
                notes = ?, contact_consent = ?, preferred_contact_method = ?
            WHERE id = ?
            """, input.firstName().trim(), input.lastName().trim(), clean(input.gender()),
            clean(input.phone()), cleanEmail(input.email()), clean(input.district()),
            clean(input.serviceAttended()), input.invitedByMemberId(),
            input.contactConsent() ? input.followupAssigneeId() : null,
            input.contactConsent() ? input.followupDueAt() : null,
            consentWithdrawn ? "CONSENT_WITHDRAWN" : input.contactConsent() ? nextStatus : "CONSENT_WITHDRAWN",
            input.interestedInJoining(), clean(input.notes()), input.contactConsent(),
            input.contactConsent() ? clean(input.preferredContactMethod()) : null, id);
        audit(actorId(authentication), "VISITOR_UPDATED", id,
            consentWithdrawn ? "Updated visitor and withdrew contact consent" : "Updated visitor record");
        return findVisitor(id);
    }

    @PostMapping("/{id}/visits")
    @Transactional
    VisitorVisit addVisit(
        @PathVariable UUID id,
        @Valid @RequestBody VisitInput input,
        Authentication authentication
    ) {
        VisitorRecord visitor = findVisitor(id);
        LocalDate visitedAt = input.visitedAt() == null ? LocalDate.now() : input.visitedAt();
        UUID visitId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO visitor_visits (id, visitor_id, visited_at, service_attended, invited_by_member_id, notes)
            VALUES (?, ?, ?, ?, ?, ?)
            """, visitId, id, Date.valueOf(visitedAt), clean(input.serviceAttended()),
            input.invitedByMemberId(), clean(input.notes()));
        jdbc.update("""
            UPDATE visitors
            SET last_visit_at = GREATEST(last_visit_at, ?), visit_count = visit_count + 1,
                service_attended = COALESCE(?, service_attended)
            WHERE id = ?
            """, Date.valueOf(visitedAt), clean(input.serviceAttended()), id);
        audit(actorId(authentication), "VISITOR_VISIT_RECORDED", id,
            "Recorded an additional visit for " + visitor.visitorNumber());
        return jdbc.queryForObject("""
            SELECT vv.id, vv.visited_at, vv.service_attended, vv.invited_by_member_id,
                   NULLIF(concat_ws(' ', m.first_name, m.last_name), '') AS invited_by_name, vv.notes
            FROM visitor_visits vv LEFT JOIN members m ON m.id = vv.invited_by_member_id
            WHERE vv.id = ?
            """, (rs, row) -> new VisitorVisit(
            rs.getObject("id", UUID.class), rs.getObject("visited_at", LocalDate.class),
            rs.getString("service_attended"), rs.getObject("invited_by_member_id", UUID.class),
            rs.getString("invited_by_name"), rs.getString("notes")
        ), visitId);
    }

    @PostMapping("/{id}/followups")
    @Transactional
    VisitorContact addFollowup(
        @PathVariable UUID id,
        @Valid @RequestBody FollowupInput input,
        Authentication authentication
    ) {
        VisitorRecord visitor = findVisitor(id);
        if (!visitor.contactConsent()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "The visitor has not consented to follow-up contact.");
        }
        validateContactMethod(input.method());
        if (input.nextFollowupAt() != null && input.assignedTo() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Assign an owner before scheduling the next follow-up.");
        }
        UUID actor = actorId(authentication);
        UUID idForRecord = UUID.randomUUID();
        OffsetDateTime contactAt = input.contactAt() == null ? OffsetDateTime.now() : input.contactAt();
        jdbc.update("""
            INSERT INTO follow_up_records
                (id, visitor_id, assigned_to, contact_at, method, outcome, next_followup_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, idForRecord, id, input.assignedTo(), contactAt, input.method(),
            clean(input.outcome()), input.nextFollowupAt(), actor);
        String nextStatus = input.nextFollowupAt() == null ? "CONTACTED" : "SCHEDULED";
        jdbc.update("""
            UPDATE visitors
            SET followup_assignee_id = ?, followup_due_at = ?, followup_status = ?
            WHERE id = ?
            """, input.nextFollowupAt() == null ? visitor.followupAssigneeId() : input.assignedTo(),
            input.nextFollowupAt(), nextStatus, id);
        audit(actor, "VISITOR_FOLLOWUP_RECORDED", id,
            "Recorded consented " + input.method().toLowerCase(Locale.ROOT) + " follow-up");
        return new VisitorContact(idForRecord, contactAt.toInstant().toString(), input.method(),
            clean(input.outcome()), input.nextFollowupAt() == null ? null : input.nextFollowupAt().toInstant().toString(),
            input.assignedTo(), memberName(input.assignedTo()));
    }

    @PostMapping("/{id}/convert")
    @Transactional
    VisitorRecord convert(
        @PathVariable UUID id,
        @Valid @RequestBody ConvertInput input,
        Authentication authentication
    ) {
        VisitorRecord visitor = findVisitor(id);
        if (visitor.convertedMemberId() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This visitor is already linked to a member.");
        }
        UUID memberId;
        UUID actor = actorId(authentication);
        if (input.memberId() != null) {
            requireMember(input.memberId());
            memberId = input.memberId();
        } else {
            if (visitor.email() != null) {
                List<UUID> duplicate = jdbc.query(
                    "SELECT id FROM members WHERE archived_at IS NULL AND lower(email) = lower(?) LIMIT 1",
                    (rs, row) -> rs.getObject("id", UUID.class), visitor.email());
                if (!duplicate.isEmpty()) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "A member with this email already exists. Search and link that member instead of creating a duplicate.");
                }
            }
            memberId = createMemberFromVisitor(visitor, actor);
        }
        jdbc.update("""
            UPDATE visitors SET converted_member_id = ?, followup_status = 'CONVERTED', followup_due_at = NULL
            WHERE id = ?
            """, memberId, id);
        Integer existingJourney = jdbc.queryForObject("""
            SELECT count(*) FROM spiritual_journey_records
            WHERE member_id = ? AND status = 'ACTIVE'
            """, Integer.class, memberId);
        Integer visitorJourney = jdbc.queryForObject("""
            SELECT count(*) FROM spiritual_journey_records
            WHERE visitor_id = ? AND status = 'ACTIVE'
            """, Integer.class, id);
        if (existingJourney != null && existingJourney > 0 && visitorJourney != null && visitorJourney > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "This member and visitor both have active spiritual journeys. Reconcile the journeys before linking them.");
        }
        jdbc.update("""
            UPDATE spiritual_journey_records
            SET member_id = ?, visitor_id = NULL, updated_at = now()
            WHERE visitor_id = ?
            """, memberId, id);
        audit(actor, "VISITOR_CONVERTED", id, "Linked visitor to member " + memberId);
        return findVisitor(id);
    }

    private UUID createMemberFromVisitor(VisitorRecord visitor, UUID actor) {
        UUID id = UUID.randomUUID();
        String memberNumber = "GL-" + Year.now() + "-" + id.toString().substring(0, 8).toUpperCase(Locale.ROOT);
        jdbc.update("""
            INSERT INTO members (
                id, member_number, first_name, last_name, gender, phone, email, district,
                status, joined_at, registered_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', CURRENT_DATE, ?)
            """, id, memberNumber, visitor.firstName(), visitor.lastName(),
            visitor.gender() == null ? "UNSPECIFIED" : visitor.gender(),
            visitor.phone(), visitor.email(), visitor.district(), actor);
        jdbc.update("""
            INSERT INTO member_status_history (member_id, new_status, changed_by, reason)
            VALUES (?, 'PENDING', ?, 'Visitor converted to pending member')
            """, id, actor);
        jdbc.update("""
            INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
            VALUES (?, 'MEMBER_CREATED_FROM_VISITOR', 'MEMBER', ?, jsonb_build_object('visitorId', ?))
            """, actor, id, visitor.id());
        return id;
    }

    private VisitorRecord findVisitor(UUID id) {
        List<VisitorRecord> rows = jdbc.query("""
            SELECT v.id, v.visitor_number, v.first_name, v.last_name, v.gender, v.phone, v.email,
                   v.district, v.first_visit_at, v.last_visit_at, v.visit_count, v.service_attended,
                   v.invited_by_member_id,
                   NULLIF(concat_ws(' ', inviter.first_name, inviter.last_name), '') AS invited_by_name,
                   v.followup_assignee_id,
                   NULLIF(concat_ws(' ', assignee.first_name, assignee.last_name), '') AS assignee_name,
                   v.followup_due_at, v.followup_status, v.interested_in_joining, v.contact_consent,
                   v.preferred_contact_method, v.notes, v.converted_member_id,
                   NULLIF(concat_ws(' ', converted.first_name, converted.last_name), '') AS converted_member_name
            FROM visitors v
            LEFT JOIN members inviter ON inviter.id = v.invited_by_member_id
            LEFT JOIN members assignee ON assignee.id = v.followup_assignee_id
            LEFT JOIN members converted ON converted.id = v.converted_member_id
            WHERE v.id = ?
            """, VISITOR_MAPPER, id);
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Visitor was not found.");
        }
        return rows.get(0);
    }

    private String memberName(UUID id) {
        if (id == null) return null;
        return jdbc.query(
            "SELECT concat_ws(' ', first_name, last_name) FROM members WHERE id = ?",
            rs -> rs.next() ? rs.getString(1) : null, id);
    }

    private void validateContact(
        boolean consent, String method, UUID assignee, OffsetDateTime dueAt
    ) {
        if (method != null && !method.isBlank()) validateContactMethod(method);
        if (!consent && (assignee != null || dueAt != null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Follow-up assignment and due dates require contact consent.");
        }
        if (dueAt != null && assignee == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Assign a follow-up owner when setting a due date.");
        }
    }

    private void validateContactMethod(String method) {
        if (method == null || !CONTACT_METHODS.contains(method.trim().toUpperCase(Locale.ROOT))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Preferred contact method is not valid.");
        }
    }

    private String normalizeStatus(String status) {
        String value = status == null || status.isBlank() ? "NEW" : status.trim().toUpperCase(Locale.ROOT);
        if (!FOLLOWUP_STATUSES.contains(value)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Visitor follow-up status is not valid.");
        }
        return value;
    }

    private void requireMember(UUID id) {
        Integer count = jdbc.queryForObject(
            "SELECT count(*) FROM members WHERE id = ? AND archived_at IS NULL", Integer.class, id);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected member was not found.");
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
            VALUES (?, ?, 'VISITOR', ?, jsonb_build_object('summary', ?))
            """, actor, action, entityId, summary);
    }

    private long count(String sql) {
        Long value = jdbc.queryForObject(sql, Long.class);
        return value == null ? 0 : value;
    }

    private static void validatePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Page must be non-negative and size must be between 1 and 100.");
        }
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String cleanEmail(String value) {
        return value == null || value.isBlank() ? null : value.trim().toLowerCase(Locale.ROOT);
    }

    public record VisitorSummary(long total, long converted, long overdueFollowups, long noContactConsent) {}

    public record VisitorPage(List<VisitorRecord> content, long totalElements, int totalPages, int number, int size) {}

    public record VisitorRecord(
        UUID id, String visitorNumber, String firstName, String lastName, String gender, String phone, String email,
        String district, LocalDate firstVisitAt, LocalDate lastVisitAt, int visitCount, String serviceAttended,
        UUID invitedByMemberId, String invitedByName, UUID followupAssigneeId, String assigneeName,
        String followupDueAt, String followupStatus, Boolean interestedInJoining, boolean contactConsent,
        String preferredContactMethod, String notes, UUID convertedMemberId, String convertedMemberName
    ) {}

    public record VisitorDetail(VisitorRecord visitor, List<VisitorVisit> visits, List<VisitorContact> contacts) {}

    public record VisitorVisit(
        UUID id, LocalDate visitedAt, String serviceAttended, UUID invitedByMemberId,
        String invitedByName, String notes
    ) {}

    public record VisitorContact(
        UUID id, String contactAt, String method, String outcome, String nextFollowupAt,
        UUID assignedTo, String assignedToName
    ) {}

    public record MemberMatch(UUID id, String memberNumber, String firstName, String middleName, String lastName) {}

    public record VisitorInput(
        @NotBlank @Size(max = 80) String firstName,
        @NotBlank @Size(max = 80) String lastName,
        @Size(max = 20) String gender,
        @Size(max = 30) String phone,
        @Email @Size(max = 254) String email,
        @Size(max = 100) String district,
        LocalDate firstVisitAt,
        @Size(max = 120) String serviceAttended,
        UUID invitedByMemberId,
        UUID followupAssigneeId,
        OffsetDateTime followupDueAt,
        String followupStatus,
        Boolean interestedInJoining,
        boolean contactConsent,
        @Size(max = 24) String preferredContactMethod,
        @Size(max = 5000) String notes
    ) {}

    public record VisitorUpdateInput(
        @NotBlank @Size(max = 80) String firstName,
        @NotBlank @Size(max = 80) String lastName,
        @Size(max = 20) String gender,
        @Size(max = 30) String phone,
        @Email @Size(max = 254) String email,
        @Size(max = 100) String district,
        @Size(max = 120) String serviceAttended,
        UUID invitedByMemberId,
        UUID followupAssigneeId,
        OffsetDateTime followupDueAt,
        String followupStatus,
        Boolean interestedInJoining,
        boolean contactConsent,
        @Size(max = 24) String preferredContactMethod,
        @Size(max = 5000) String notes
    ) {}

    public record VisitInput(LocalDate visitedAt, @Size(max = 120) String serviceAttended, UUID invitedByMemberId, @Size(max = 5000) String notes) {}

    public record FollowupInput(
        OffsetDateTime contactAt,
        @NotBlank @Size(max = 40) String method,
        @Size(max = 5000) String outcome,
        OffsetDateTime nextFollowupAt,
        UUID assignedTo
    ) {}

    public record ConvertInput(UUID memberId) {}
}
