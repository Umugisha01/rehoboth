package org.itorerolink.api.pastoral;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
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

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/pastoral-care")
public class PastoralCareController {
    private static final Set<String> STATUSES = Set.of("OPEN", "FOLLOW_UP_REQUIRED", "IN_PROGRESS", "COMPLETED");
    private static final Set<String> PRIORITIES = Set.of("NORMAL", "HIGH", "URGENT");
    private final JdbcTemplate jdbc;

    public PastoralCareController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/summary")
    CareSummary summary() {
        return new CareSummary(
            count("SELECT count(*) FROM pastoral_care_records WHERE status <> 'COMPLETED'"),
            count("SELECT count(*) FROM pastoral_care_records WHERE status = 'FOLLOW_UP_REQUIRED'"),
            count("""
                SELECT count(*) FROM pastoral_followups f
                JOIN pastoral_care_records c ON c.id = f.care_record_id
                WHERE f.completed_at IS NULL AND f.due_at < now() AND c.status <> 'COMPLETED'
                """),
            count("""
                SELECT count(*) FROM pastoral_care_records
                WHERE status <> 'COMPLETED' AND priority IN ('HIGH','URGENT')
                """)
        );
    }

    @GetMapping("/members")
    List<CareMemberMatch> memberMatches(@RequestParam String search) {
        String normalized = search.trim();
        if (normalized.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter at least two characters to search members.");
        }
        String term = "%" + normalized + "%";
        return jdbc.query("""
            SELECT id, member_number, first_name, middle_name, last_name
            FROM members
            WHERE archived_at IS NULL
              AND (first_name ILIKE ? OR middle_name ILIKE ? OR last_name ILIKE ? OR member_number ILIKE ?)
            ORDER BY last_name, first_name
            LIMIT 25
            """, (rs, row) -> new CareMemberMatch(
            rs.getObject("id", UUID.class), rs.getString("member_number"),
            rs.getString("first_name"), rs.getString("middle_name"), rs.getString("last_name")
        ), term, term, term, term);
    }

    @GetMapping
    CarePage list(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "") String priority,
        @RequestParam(defaultValue = "") String assigneeId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        validatePage(page, size);
        String statusFilter = normalizeFilter(status, STATUSES, "Case status");
        String priorityFilter = normalizeFilter(priority, PRIORITIES, "Priority");
        UUID assigneeFilter = parseUuid(assigneeId, "Assignee");
        String term = "%" + search.trim() + "%";
        String filter = """
            FROM pastoral_care_records c
            JOIN members subject ON subject.id = c.member_id
            LEFT JOIN members owner ON owner.id = c.assigned_to
            WHERE (CAST(? AS varchar) IS NULL OR c.status = ?)
              AND (CAST(? AS varchar) IS NULL OR c.priority = ?)
              AND (CAST(? AS uuid) IS NULL OR c.assigned_to = ?)
              AND (? = '%%' OR subject.first_name ILIKE ? OR subject.last_name ILIKE ?
                   OR subject.member_number ILIKE ? OR c.care_type ILIKE ?)
            """;
        Long total = jdbc.queryForObject("SELECT count(*) " + filter, Long.class,
            statusFilter, statusFilter, priorityFilter, priorityFilter, assigneeFilter, assigneeFilter,
            term, term, term, term, term);
        List<CareCase> cases = jdbc.query("""
            SELECT c.id, c.member_id, subject.member_number,
                   concat_ws(' ', subject.first_name, subject.middle_name, subject.last_name) AS member_name,
                   c.care_type, c.scheduled_at, c.assigned_to,
                   NULLIF(concat_ws(' ', owner.first_name, owner.last_name), '') AS assigned_to_name,
                   c.priority, c.status, c.restricted_notes, c.outcome, c.created_at,
                   (SELECT count(*) FROM pastoral_followups f WHERE f.care_record_id = c.id AND f.completed_at IS NULL) AS open_followups,
                   (SELECT min(f.due_at) FROM pastoral_followups f WHERE f.care_record_id = c.id AND f.completed_at IS NULL) AS next_followup_at
            """ + filter + """
            ORDER BY CASE c.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END,
                     CASE WHEN c.status = 'COMPLETED' THEN 1 ELSE 0 END,
                     COALESCE((SELECT min(f.due_at) FROM pastoral_followups f
                               WHERE f.care_record_id = c.id AND f.completed_at IS NULL), c.scheduled_at) NULLS LAST,
                     c.created_at DESC
            LIMIT ? OFFSET ?
            """, (rs, row) -> new CareCase(
            rs.getObject("id", UUID.class), rs.getObject("member_id", UUID.class),
            rs.getString("member_number"), rs.getString("member_name"), rs.getString("care_type"),
            rs.getTimestamp("scheduled_at") == null ? null : rs.getTimestamp("scheduled_at").toInstant().toString(),
            rs.getObject("assigned_to", UUID.class), rs.getString("assigned_to_name"),
            rs.getString("priority"), rs.getString("status"), rs.getString("restricted_notes"),
            rs.getString("outcome"), rs.getTimestamp("created_at").toInstant().toString(),
            rs.getInt("open_followups"),
            rs.getTimestamp("next_followup_at") == null ? null : rs.getTimestamp("next_followup_at").toInstant().toString()
        ), statusFilter, statusFilter, priorityFilter, priorityFilter, assigneeFilter, assigneeFilter,
            term, term, term, term, term, size, (long) page * size);
        long count = total == null ? 0 : total;
        return new CarePage(cases, count, (int) Math.ceil((double) count / size), page, size);
    }

    @GetMapping("/{id}")
    CareDetail detail(@PathVariable UUID id) {
        CareCase careCase = findCase(id);
        List<CareFollowup> followups = jdbc.query("""
            SELECT f.id, f.care_record_id, f.assigned_to,
                   NULLIF(concat_ws(' ', owner.first_name, owner.last_name), '') AS assigned_to_name,
                   f.due_at, f.completed_at, f.notes, f.created_by
            FROM pastoral_followups f
            LEFT JOIN members owner ON owner.id = f.assigned_to
            WHERE f.care_record_id = ?
            ORDER BY f.due_at DESC NULLS LAST, f.id DESC
            """, (rs, row) -> new CareFollowup(
            rs.getObject("id", UUID.class), rs.getObject("care_record_id", UUID.class),
            rs.getObject("assigned_to", UUID.class),
            rs.getString("assigned_to_name"),
            rs.getTimestamp("due_at") == null ? null : rs.getTimestamp("due_at").toInstant().toString(),
            rs.getTimestamp("completed_at") == null ? null : rs.getTimestamp("completed_at").toInstant().toString(),
            rs.getString("notes"), rs.getObject("created_by", UUID.class)
        ), id);
        return new CareDetail(careCase, followups);
    }

    @PostMapping
    @Transactional
    CareCase create(@Valid @RequestBody CareInput input, Authentication authentication) {
        requireMember(input.memberId());
        requireMember(input.assignedTo());
        String priority = normalizeValue(input.priority(), "NORMAL", PRIORITIES, "Priority");
        String status = normalizeValue(input.status(), "OPEN", STATUSES, "Case status");
        UUID id = UUID.randomUUID();
        UUID actor = actorId(authentication);
        jdbc.update("""
            INSERT INTO pastoral_care_records
                (id, member_id, care_type, scheduled_at, assigned_to, priority, status,
                 restricted_notes, outcome, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, input.memberId(), input.careType().trim(), input.scheduledAt(),
            input.assignedTo(), priority, status, clean(input.restrictedNotes()), clean(input.outcome()), actor);
        audit(actor, "PASTORAL_CASE_CREATED", id, "Opened " + input.careType() + " care case");
        return findCase(id);
    }

    @PatchMapping("/{id}")
    @Transactional
    CareCase update(
        @PathVariable UUID id,
        @Valid @RequestBody CareUpdateInput input,
        Authentication authentication
    ) {
        findCase(id);
        requireMember(input.assignedTo());
        String priority = normalizeValue(input.priority(), null, PRIORITIES, "Priority");
        String status = normalizeValue(input.status(), null, STATUSES, "Case status");
        if ("COMPLETED".equals(status)) {
            Integer openFollowups = jdbc.queryForObject("""
                SELECT count(*) FROM pastoral_followups
                WHERE care_record_id = ? AND completed_at IS NULL
                """, Integer.class, id);
            if (openFollowups != null && openFollowups > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Complete all open follow-ups before closing the care case.");
            }
        }
        jdbc.update("""
            UPDATE pastoral_care_records
            SET care_type = ?, scheduled_at = ?, assigned_to = ?, priority = ?, status = ?,
                restricted_notes = ?, outcome = ?
            WHERE id = ?
            """, input.careType().trim(), input.scheduledAt(), input.assignedTo(),
            priority, status, clean(input.restrictedNotes()), clean(input.outcome()), id);
        audit(actorId(authentication), "PASTORAL_CASE_UPDATED", id,
            "Updated pastoral case; status=" + status + "; priority=" + priority);
        return findCase(id);
    }

    @PostMapping("/{id}/followups")
    @Transactional
    CareFollowup addFollowup(
        @PathVariable UUID id,
        @Valid @RequestBody FollowupInput input,
        Authentication authentication
    ) {
        CareCase careCase = findCase(id);
        if ("COMPLETED".equals(careCase.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Reopen the care case before adding follow-up.");
        }
        requireMember(input.assignedTo());
        UUID followupId = UUID.randomUUID();
        UUID actor = actorId(authentication);
        jdbc.update("""
            INSERT INTO pastoral_followups (id, care_record_id, assigned_to, due_at, notes, created_by)
            VALUES (?, ?, ?, ?, ?, ?)
            """, followupId, id, input.assignedTo(), input.dueAt(), clean(input.notes()), actor);
        jdbc.update("UPDATE pastoral_care_records SET status = 'FOLLOW_UP_REQUIRED' WHERE id = ?", id);
        audit(actor, "PASTORAL_FOLLOWUP_CREATED", id, "Scheduled pastoral follow-up");
        return findFollowup(followupId);
    }

    @PatchMapping("/{id}/followups/{followupId}")
    @Transactional
    CareFollowup updateFollowup(
        @PathVariable UUID id,
        @PathVariable UUID followupId,
        @Valid @RequestBody FollowupUpdateInput input,
        Authentication authentication
    ) {
        findCase(id);
        CareFollowup followup = findFollowup(followupId);
        if (!followup.caseId().equals(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Follow-up was not found for this case.");
        }
        UUID assignee = input.assignedTo() == null ? followup.assignedTo() : input.assignedTo();
        if (assignee != null) requireMember(assignee);
        OffsetDateTime completedAt = Boolean.TRUE.equals(input.complete()) ? OffsetDateTime.now() : null;
        jdbc.update("""
            UPDATE pastoral_followups
            SET assigned_to = ?, due_at = COALESCE(?, due_at),
                completed_at = COALESCE(?, completed_at), notes = COALESCE(?, notes)
            WHERE id = ? AND care_record_id = ?
            """, assignee, input.dueAt(), completedAt, clean(input.notes()), followupId, id);
        Integer remaining = jdbc.queryForObject("""
            SELECT count(*) FROM pastoral_followups
            WHERE care_record_id = ? AND completed_at IS NULL
            """, Integer.class, id);
        if (Boolean.TRUE.equals(input.complete()) && (remaining == null || remaining == 0)) {
            jdbc.update("""
                UPDATE pastoral_care_records SET status = 'IN_PROGRESS'
                WHERE id = ? AND status = 'FOLLOW_UP_REQUIRED'
                """, id);
        }
        audit(actorId(authentication), Boolean.TRUE.equals(input.complete())
            ? "PASTORAL_FOLLOWUP_COMPLETED" : "PASTORAL_FOLLOWUP_UPDATED",
            id, "Updated pastoral follow-up");
        return findFollowup(followupId);
    }

    private CareCase findCase(UUID id) {
        List<CareCase> cases = jdbc.query("""
            SELECT c.id, c.member_id, subject.member_number,
                   concat_ws(' ', subject.first_name, subject.middle_name, subject.last_name) AS member_name,
                   c.care_type, c.scheduled_at, c.assigned_to,
                   NULLIF(concat_ws(' ', owner.first_name, owner.last_name), '') AS assigned_to_name,
                   c.priority, c.status, c.restricted_notes, c.outcome, c.created_at,
                   (SELECT count(*) FROM pastoral_followups f WHERE f.care_record_id = c.id AND f.completed_at IS NULL) AS open_followups,
                   (SELECT min(f.due_at) FROM pastoral_followups f WHERE f.care_record_id = c.id AND f.completed_at IS NULL) AS next_followup_at
            FROM pastoral_care_records c
            JOIN members subject ON subject.id = c.member_id
            LEFT JOIN members owner ON owner.id = c.assigned_to
            WHERE c.id = ?
            """, (rs, row) -> new CareCase(
            rs.getObject("id", UUID.class), rs.getObject("member_id", UUID.class),
            rs.getString("member_number"), rs.getString("member_name"), rs.getString("care_type"),
            rs.getTimestamp("scheduled_at") == null ? null : rs.getTimestamp("scheduled_at").toInstant().toString(),
            rs.getObject("assigned_to", UUID.class), rs.getString("assigned_to_name"),
            rs.getString("priority"), rs.getString("status"), rs.getString("restricted_notes"),
            rs.getString("outcome"), rs.getTimestamp("created_at").toInstant().toString(),
            rs.getInt("open_followups"),
            rs.getTimestamp("next_followup_at") == null ? null : rs.getTimestamp("next_followup_at").toInstant().toString()
        ), id);
        if (cases.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pastoral care case was not found.");
        }
        return cases.get(0);
    }

    private CareFollowup findFollowup(UUID id) {
        List<CareFollowup> rows = jdbc.query("""
            SELECT f.id, f.care_record_id, f.assigned_to,
                   NULLIF(concat_ws(' ', m.first_name, m.last_name), '') AS assigned_to_name,
                   f.due_at, f.completed_at, f.notes, f.created_by
            FROM pastoral_followups f LEFT JOIN members m ON m.id = f.assigned_to
            WHERE f.id = ?
            """, (rs, row) -> new CareFollowup(
            rs.getObject("id", UUID.class), rs.getObject("care_record_id", UUID.class),
            rs.getObject("assigned_to", UUID.class), rs.getString("assigned_to_name"),
            rs.getTimestamp("due_at") == null ? null : rs.getTimestamp("due_at").toInstant().toString(),
            rs.getTimestamp("completed_at") == null ? null : rs.getTimestamp("completed_at").toInstant().toString(),
            rs.getString("notes"), rs.getObject("created_by", UUID.class)
        ), id);
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pastoral follow-up was not found.");
        }
        return rows.get(0);
    }

    private void requireMember(UUID id) {
        Integer count = jdbc.queryForObject(
            "SELECT count(*) FROM members WHERE id = ? AND archived_at IS NULL", Integer.class, id);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected church member was not found.");
        }
    }

    private String normalizeFilter(String value, Set<String> allowed, String label) {
        if (value == null || value.isBlank()) return null;
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is not valid.");
        }
        return normalized;
    }

    private String normalizeValue(String value, String fallback, Set<String> allowed, String label) {
        String normalized = value == null || value.isBlank() ? fallback : value.trim().toUpperCase(Locale.ROOT);
        if (normalized == null || !allowed.contains(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is not valid.");
        }
        return normalized;
    }

    private UUID parseUuid(String value, String label) {
        if (value == null || value.isBlank()) return null;
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " identifier is not valid.");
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
            VALUES (?, ?, 'PASTORAL_CARE', ?, jsonb_build_object('summary', ?))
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

    public record CareSummary(long openCases, long requiringFollowup, long overdueFollowups, long highPriorityCases) {}
    public record CareMemberMatch(UUID id, String memberNumber, String firstName, String middleName, String lastName) {}
    public record CarePage(List<CareCase> content, long totalElements, int totalPages, int number, int size) {}
    public record CareDetail(CareCase careCase, List<CareFollowup> followups) {}
    public record CareCase(
        UUID id, UUID memberId, String memberNumber, String memberName, String careType, String scheduledAt,
        UUID assignedTo, String assignedToName, String priority, String status, String restrictedNotes,
        String outcome, String createdAt, int openFollowups, String nextFollowupAt
    ) {}
    public record CareFollowup(
        UUID id, UUID caseId, UUID assignedTo, String assignedToName,
        String dueAt, String completedAt, String notes, UUID createdBy
    ) {}
    public record CareInput(
        @NotNull UUID memberId, @NotBlank @Size(max = 40) String careType,
        OffsetDateTime scheduledAt, @NotNull UUID assignedTo, String priority, String status,
        @Size(max = 10000) String restrictedNotes, @Size(max = 5000) String outcome
    ) {}
    public record CareUpdateInput(
        @NotBlank @Size(max = 40) String careType, OffsetDateTime scheduledAt,
        @NotNull UUID assignedTo, @NotBlank String priority, @NotBlank String status,
        @Size(max = 10000) String restrictedNotes, @Size(max = 5000) String outcome
    ) {}
    public record FollowupInput(
        @NotNull UUID assignedTo, OffsetDateTime dueAt, @Size(max = 10000) String notes
    ) {}
    public record FollowupUpdateInput(
        Boolean complete, UUID assignedTo, OffsetDateTime dueAt, @Size(max = 10000) String notes
    ) {}
}
