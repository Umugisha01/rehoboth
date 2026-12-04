package org.itorerolink.api.administration;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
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

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/administration")
public class AdministrationController {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;

    public AdministrationController(JdbcTemplate jdbc, PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping("/overview")
    AdministrationOverview overview() {
        return new AdministrationOverview(
            count("SELECT count(*) FROM app_users"),
            count("SELECT count(*) FROM app_users WHERE enabled = TRUE"),
            count("SELECT count(*) FROM app_users WHERE enabled = FALSE"),
            count("SELECT count(*) FROM roles"),
            count("SELECT count(*) FROM ministry_leadership WHERE status = 'ACTIVE'"),
            count("SELECT count(*) FROM audit_logs WHERE occurred_at >= now() - INTERVAL '24 hours'")
        );
    }

    @GetMapping("/users")
    List<AdminUser> users(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String status
    ) {
        if (!status.isBlank() && !Set.of("ACTIVE", "DISABLED").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Account status is not valid.");
        }
        Boolean enabledFilter = status.isBlank() ? null : status.equals("ACTIVE");
        String term = "%" + search.trim() + "%";
        return jdbc.query("""
            SELECT u.id, u.email, u.display_name, u.enabled, u.created_at, u.last_login_at,
                   COALESCE(string_agg(ur.role, ',' ORDER BY ur.role), '') AS role_codes
            FROM app_users u
            LEFT JOIN app_user_roles ur ON ur.user_id = u.id
            WHERE (CAST(? AS boolean) IS NULL OR u.enabled = CAST(? AS boolean))
              AND (? = '%%' OR u.email ILIKE ? OR u.display_name ILIKE ?)
            GROUP BY u.id
            ORDER BY u.display_name, u.email
            """,
            (rs, row) -> userFromRow(
                rs.getObject("id", UUID.class), rs.getString("email"), rs.getString("display_name"),
                rs.getBoolean("enabled"), rs.getTimestamp("created_at").toInstant().toString(),
                rs.getTimestamp("last_login_at") == null ? null : rs.getTimestamp("last_login_at").toInstant().toString(),
                rs.getString("role_codes")
            ),
            enabledFilter, enabledFilter,
            term, term, term
        );
    }

    @PostMapping("/users")
    @Transactional
    AdminUser createUser(@Valid @RequestBody CreateUserInput input, Authentication authentication) {
        String email = input.email().trim().toLowerCase(Locale.ROOT);
        String password = validatePassword(input.password());
        List<String> roles = normalizeRoles(input.roles());
        validateRoleAssignment(roles, authentication);
        UUID actorId = actorId(authentication);
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO app_users (id, email, password_hash, display_name, enabled)
            VALUES (?, ?, ?, ?, TRUE)
            """, id, email, passwordEncoder.encode(password), input.displayName().trim());
        replaceRoles(id, roles);
        audit(actorId, "ADMIN_USER_CREATED", "USER", id,
            "Created " + email + " with roles " + String.join(", ", roles));
        return findUser(id);
    }

    @PatchMapping("/users/{id}")
    @Transactional
    AdminUser updateUser(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateUserInput input,
        Authentication authentication
    ) {
        AdminUser current = findUser(id);
        List<String> roles = normalizeRoles(input.roles());
        validateRoleAssignment(roles, authentication);
        UUID actorId = actorId(authentication);
        boolean selfUpdate = current.id().equals(actorId);
        if (selfUpdate && (!input.enabled() || !roles.equals(current.roles()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You cannot disable your own account or change your own roles.");
        }
        if (current.roles().contains("SUPER_ADMIN") && !isSuperAdmin(authentication)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only a Super Admin can modify a Super Admin account.");
        }
        if (current.enabled() && current.roles().contains("SUPER_ADMIN")
            && (!input.enabled() || !roles.contains("SUPER_ADMIN"))) {
            long otherEnabledSuperAdmins = jdbc.queryForObject("""
                SELECT count(*)
                FROM app_users u
                JOIN app_user_roles ur ON ur.user_id = u.id
                WHERE u.enabled = TRUE AND ur.role = 'SUPER_ADMIN' AND u.id <> ?
                """, Long.class, id);
            if (otherEnabledSuperAdmins == 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "The last enabled Super Admin cannot be disabled or demoted.");
            }
        }

        String nextPassword = input.password() == null || input.password().isBlank()
            ? null : validatePassword(input.password());
        boolean accessChanged = current.enabled() != input.enabled()
            || !current.roles().equals(roles)
            || nextPassword != null;
        jdbc.update("UPDATE app_users SET display_name = ?, enabled = ? WHERE id = ?",
            input.displayName().trim(), input.enabled(), id);
        replaceRoles(id, roles);
        if (nextPassword != null) {
            jdbc.update("UPDATE app_users SET password_hash = ? WHERE id = ?", passwordEncoder.encode(nextPassword), id);
        }
        if (accessChanged) {
            jdbc.update("DELETE FROM SPRING_SESSION WHERE lower(PRINCIPAL_NAME) = lower(?)", current.email());
        }
        audit(actorId, "ADMIN_USER_UPDATED", "USER", id,
            "Updated account access for " + current.email() + "; enabled=" + input.enabled()
                + "; roles=" + String.join(", ", roles)
                + (nextPassword == null ? "" : "; password reset"));
        return findUser(id);
    }

    @GetMapping("/roles")
    List<AdminRole> roles() {
        return jdbc.query("""
            SELECT r.code, r.name, r.description,
                   COALESCE(string_agg(rp.permission, ',' ORDER BY rp.permission), '') AS permission_codes
            FROM roles r
            LEFT JOIN role_permissions rp ON rp.role = r.code
            GROUP BY r.code, r.name, r.description
            ORDER BY r.name
            """, (rs, row) -> new AdminRole(
                rs.getString("code"), rs.getString("name"), rs.getString("description"),
                splitCodes(rs.getString("permission_codes"))
            ));
    }

    @GetMapping("/leadership")
    List<LeadershipAppointment> leadership(@RequestParam(defaultValue = "ALL") String status) {
        if (!Set.of("ALL", "ACTIVE", "ENDED", "SUSPENDED").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Leadership status is not valid.");
        }
        String filter = status.equals("ALL") ? null : status;
        return jdbc.query("""
            SELECT ml.id, ml.ministry_id, m.name AS ministry_name, ml.member_id,
                   cm.member_number, cm.first_name, cm.middle_name, cm.last_name,
                   mr.name AS position, ml.responsibilities, ml.starts_on, ml.ends_on,
                   ml.status, ml.notes
            FROM ministry_leadership ml
            JOIN ministries m ON m.id = ml.ministry_id
            JOIN members cm ON cm.id = ml.member_id
            JOIN ministry_roles mr ON mr.id = ml.role_id
            WHERE (CAST(? AS varchar) IS NULL OR ml.status = ?)
            ORDER BY ml.starts_on DESC, m.name, cm.last_name, cm.first_name
            """, (rs, row) -> new LeadershipAppointment(
                rs.getObject("id", UUID.class), rs.getObject("ministry_id", UUID.class),
                rs.getString("ministry_name"), rs.getObject("member_id", UUID.class),
                rs.getString("member_number"),
                String.join(" ", Arrays.asList(rs.getString("first_name"), rs.getString("middle_name"), rs.getString("last_name"))
                    .stream().filter(value -> value != null && !value.isBlank()).toList()),
                rs.getString("position"), rs.getString("responsibilities"),
                rs.getObject("starts_on", LocalDate.class), rs.getObject("ends_on", LocalDate.class),
                rs.getString("status"), rs.getString("notes")
            ), filter, filter);
    }

    @PostMapping("/leadership")
    @Transactional
    LeadershipAppointment appointLeader(
        @Valid @RequestBody LeadershipInput input,
        Authentication authentication
    ) {
        requireExisting("SELECT count(*) FROM ministries WHERE id = ? AND archived_at IS NULL", input.ministryId(),
            "Selected ministry was not found.");
        requireExisting("SELECT count(*) FROM members WHERE id = ? AND archived_at IS NULL", input.memberId(),
            "Selected member was not found.");
        Integer roleCount = jdbc.queryForObject("SELECT count(*) FROM ministry_roles WHERE name = ?",
            Integer.class, input.position());
        if (roleCount == null || roleCount == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Leadership position is not valid.");
        }
        UUID id = UUID.randomUUID();
        UUID roleId = jdbc.queryForObject("SELECT id FROM ministry_roles WHERE name = ?", UUID.class, input.position());
        LocalDate startsOn = input.startsOn() == null ? LocalDate.now() : input.startsOn();
        jdbc.update("""
            INSERT INTO ministry_leadership
                (id, ministry_id, member_id, role_id, responsibilities, starts_on, status, appointed_by, notes)
            VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
            """, id, input.ministryId(), input.memberId(), roleId, clean(input.responsibilities()),
            startsOn, actorId(authentication), clean(input.notes()));
        audit(actorId(authentication), "ADMIN_LEADERSHIP_APPOINTED", "MINISTRY_LEADERSHIP", id,
            "Appointed member " + input.memberId() + " as " + input.position());
        return findLeadership(id);
    }

    @PatchMapping("/leadership/{id}")
    @Transactional
    LeadershipAppointment updateLeadership(
        @PathVariable UUID id,
        @Valid @RequestBody LeadershipUpdateInput input,
        Authentication authentication
    ) {
        if ("ACTIVE".equals(input.status())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ended appointments cannot be reactivated; create a new appointment.");
        }
        int updated = jdbc.update("""
            UPDATE ministry_leadership
            SET status = ?,
                ends_on = CASE WHEN ? = 'ENDED' THEN COALESCE(?, CURRENT_DATE) ELSE ends_on END,
                responsibilities = COALESCE(?, responsibilities),
                notes = COALESCE(?, notes),
                updated_at = now()
            WHERE id = ?
            """, input.status(), input.status(), input.endsOn(),
            clean(input.responsibilities()), clean(input.notes()), id);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Leadership appointment was not found.");
        }
        audit(actorId(authentication), "ADMIN_LEADERSHIP_UPDATED", "MINISTRY_LEADERSHIP", id,
            "Changed appointment status to " + input.status());
        return findLeadership(id);
    }

    @GetMapping("/audit")
    AuditPage audit(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String action,
        @RequestParam(required = false) LocalDate from,
        @RequestParam(required = false) LocalDate to,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "50") int size
    ) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page must be non-negative and size must be between 1 and 100.");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The start date must be on or before the end date.");
        }
        String actionFilter = action.isBlank() ? null : action.trim();
        String term = "%" + search.trim() + "%";
        String filter = """
            FROM audit_logs a
            LEFT JOIN app_users actor ON actor.id = a.actor_id
            WHERE (CAST(? AS varchar) IS NULL OR a.action = ?)
              AND (CAST(? AS date) IS NULL OR a.occurred_at >= ?::date)
              AND (CAST(? AS date) IS NULL OR a.occurred_at < (?::date + INTERVAL '1 day'))
              AND (? = '%%' OR a.action ILIKE ? OR a.entity_type ILIKE ?
                   OR COALESCE(actor.email, '') ILIKE ? OR COALESCE(actor.display_name, '') ILIKE ?
                   OR COALESCE(a.details::text, '') ILIKE ?)
            """;
        Long total = jdbc.queryForObject("SELECT count(*) " + filter, Long.class,
            actionFilter, actionFilter, from, from, to, to, term, term, term, term, term, term);
        List<AuditEntry> entries = jdbc.query("""
            SELECT a.id, a.action, a.entity_type, a.entity_id, a.occurred_at,
                   a.ip_address::text AS ip_address, a.details,
                   COALESCE(actor.display_name, actor.email, 'System') AS actor_name
            """ + filter + """
            ORDER BY a.occurred_at DESC
            LIMIT ? OFFSET ?
            """, (rs, row) -> new AuditEntry(
                rs.getObject("id", UUID.class), rs.getString("action"), rs.getString("entity_type"),
                rs.getObject("entity_id", UUID.class), rs.getTimestamp("occurred_at").toInstant().toString(),
                rs.getString("actor_name"), rs.getString("ip_address"), rs.getString("details")
            ), actionFilter, actionFilter, from, from, to, to, term, term, term, term, term, term,
            size, (long) page * size);
        long count = total == null ? 0 : total;
        return new AuditPage(entries, count, (int) Math.ceil((double) count / size), page, size);
    }

    private long count(String sql) {
        Long result = jdbc.queryForObject(sql, Long.class);
        return result == null ? 0 : result;
    }

    private AdminUser findUser(UUID id) {
        List<AdminUser> users = jdbc.query("""
            SELECT u.id, u.email, u.display_name, u.enabled, u.created_at, u.last_login_at,
                   COALESCE(string_agg(ur.role, ',' ORDER BY ur.role), '') AS role_codes
            FROM app_users u
            LEFT JOIN app_user_roles ur ON ur.user_id = u.id
            WHERE u.id = ?
            GROUP BY u.id
            """, (rs, row) -> userFromRow(
                rs.getObject("id", UUID.class), rs.getString("email"), rs.getString("display_name"),
                rs.getBoolean("enabled"), rs.getTimestamp("created_at").toInstant().toString(),
                rs.getTimestamp("last_login_at") == null ? null : rs.getTimestamp("last_login_at").toInstant().toString(),
                rs.getString("role_codes")
            ), id);
        if (users.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User account was not found.");
        }
        return users.get(0);
    }

    private LeadershipAppointment findLeadership(UUID id) {
        List<LeadershipAppointment> appointments = jdbc.query("""
            SELECT ml.id, ml.ministry_id, m.name AS ministry_name, ml.member_id,
                   cm.member_number, cm.first_name, cm.middle_name, cm.last_name,
                   mr.name AS position, ml.responsibilities, ml.starts_on, ml.ends_on,
                   ml.status, ml.notes
            FROM ministry_leadership ml
            JOIN ministries m ON m.id = ml.ministry_id
            JOIN members cm ON cm.id = ml.member_id
            JOIN ministry_roles mr ON mr.id = ml.role_id
            WHERE ml.id = ?
            """, (rs, row) -> new LeadershipAppointment(
                rs.getObject("id", UUID.class), rs.getObject("ministry_id", UUID.class),
                rs.getString("ministry_name"), rs.getObject("member_id", UUID.class),
                rs.getString("member_number"),
                String.join(" ", Arrays.asList(rs.getString("first_name"), rs.getString("middle_name"), rs.getString("last_name"))
                    .stream().filter(value -> value != null && !value.isBlank()).toList()),
                rs.getString("position"), rs.getString("responsibilities"),
                rs.getObject("starts_on", LocalDate.class), rs.getObject("ends_on", LocalDate.class),
                rs.getString("status"), rs.getString("notes")
            ), id);
        if (appointments.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Leadership appointment was not found.");
        }
        return appointments.get(0);
    }

    private AdminUser userFromRow(
        UUID id, String email, String displayName, boolean enabled,
        String createdAt, String lastLoginAt, String roleCodes
    ) {
        return new AdminUser(id, email, displayName, enabled, createdAt, lastLoginAt, splitCodes(roleCodes));
    }

    private List<String> normalizeRoles(List<String> roleCodes) {
        List<String> normalized = roleCodes.stream().filter(code -> code != null && !code.isBlank())
            .map(code -> code.trim().toUpperCase(Locale.ROOT)).distinct().sorted().toList();
        if (normalized.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one role must be assigned.");
        }
        for (String code : normalized) {
            Integer exists = jdbc.queryForObject("SELECT count(*) FROM roles WHERE code = ?", Integer.class, code);
            if (exists == null || exists == 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role '" + code + "' was not found.");
            }
        }
        return normalized;
    }

    private void validateRoleAssignment(List<String> roles, Authentication authentication) {
        if (roles.contains("SUPER_ADMIN") && !isSuperAdmin(authentication)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only a Super Admin can grant the Super Admin role.");
        }
    }

    private void replaceRoles(UUID userId, List<String> roles) {
        jdbc.update("DELETE FROM app_user_roles WHERE user_id = ?", userId);
        for (String role : roles) {
            jdbc.update("INSERT INTO app_user_roles (user_id, role) VALUES (?, ?)", userId, role);
        }
    }

    private String validatePassword(String password) {
        if (password == null || password.length() < 12 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Password must be at least 12 characters and no more than 72 UTF-8 bytes.");
        }
        return password;
    }

    private void requireExisting(String sql, UUID id, String message) {
        Integer count = jdbc.queryForObject(sql, Integer.class, id);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, message);
        }
    }

    private UUID actorId(Authentication authentication) {
        UUID id = jdbc.query(
            "SELECT id FROM app_users WHERE lower(email) = lower(?)",
            result -> result.next() ? result.getObject(1, UUID.class) : null,
            authentication.getName()
        );
        if (id == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "The authenticated account was not found.");
        }
        return id;
    }

    private boolean isSuperAdmin(Authentication authentication) {
        return authentication.getAuthorities().stream()
            .anyMatch(authority -> authority.getAuthority().equals("ROLE_SUPER_ADMIN"));
    }

    private void audit(UUID actorId, String action, String entityType, UUID entityId, String summary) {
        jdbc.update("""
            INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
            VALUES (?, ?, ?, ?, jsonb_build_object('summary', ?))
            """, actorId, action, entityType, entityId, summary);
    }

    private static List<String> splitCodes(String codes) {
        return codes == null || codes.isBlank() ? List.of() : Arrays.asList(codes.split(","));
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    public record AdministrationOverview(
        long totalUsers, long enabledUsers, long disabledUsers, long roles,
        long activeLeadershipAppointments, long auditEventsLast24Hours
    ) {}

    public record AdminUser(
        UUID id, String email, String displayName, boolean enabled,
        String createdAt, String lastLoginAt, List<String> roles
    ) {}

    public record AdminRole(String code, String name, String description, List<String> permissions) {}

    public record LeadershipAppointment(
        UUID id, UUID ministryId, String ministryName, UUID memberId, String memberNumber,
        String memberName, String position, String responsibilities, LocalDate startsOn,
        LocalDate endsOn, String status, String notes
    ) {}

    public record AuditEntry(
        UUID id, String action, String entityType, UUID entityId, String occurredAt,
        String actorName, String ipAddress, String details
    ) {}

    public record AuditPage(List<AuditEntry> content, long totalElements, int totalPages, int number, int size) {}

    public record CreateUserInput(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(max = 160) String displayName,
        @NotBlank @Size(min = 12, max = 72) String password,
        @NotEmpty List<@NotBlank String> roles
    ) {}

    public record UpdateUserInput(
        @NotBlank @Size(max = 160) String displayName,
        boolean enabled,
        @NotEmpty List<@NotBlank String> roles,
        @Size(max = 72) String password
    ) {}

    public record LeadershipInput(
        @NotNull UUID ministryId,
        @NotNull UUID memberId,
        @NotBlank @Size(max = 100) String position,
        @Size(max = 5000) String responsibilities,
        LocalDate startsOn,
        @Size(max = 5000) String notes
    ) {}

    public record LeadershipUpdateInput(
        @NotBlank String status,
        LocalDate endsOn,
        @Size(max = 5000) String responsibilities,
        @Size(max = 5000) String notes
    ) {}
}
