package org.itorerolink.api.dashboard;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {
    private final JdbcTemplate jdbc;

    public DashboardController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    Map<String, Object> summary(Authentication authentication) {
        long total = count("SELECT count(*) FROM members WHERE archived_at IS NULL");
        long active = count("SELECT count(*) FROM members WHERE archived_at IS NULL AND status = 'ACTIVE'");
        long inactive = count("SELECT count(*) FROM members WHERE archived_at IS NULL AND status = 'INACTIVE'");
        long pending = count("SELECT count(*) FROM members WHERE archived_at IS NULL AND status = 'PENDING'");
        long visitors = count("SELECT count(*) FROM visitors");
        long children = count("SELECT count(*) FROM children WHERE status = 'ACTIVE'");
        long youth = count("SELECT count(*) FROM youth_profiles WHERE status = 'ACTIVE'");
        long ministries = count("SELECT count(*) FROM ministries WHERE status = 'ACTIVE'");
        List<Map<String, Object>> demographics = jdbc.query(
            """
            SELECT gender, count(*) AS total
            FROM members
            WHERE archived_at IS NULL
            GROUP BY gender
            ORDER BY gender
            """,
            (rs, index) -> Map.of("label", rs.getString("gender"), "value", rs.getLong("total"))
        );
        UUID actorId = jdbc.query(
            "SELECT id FROM app_users WHERE lower(email) = lower(?)",
            result -> result.next() ? result.getObject(1, UUID.class) : null,
            authentication.getName()
        );
        long pastoralCases = jdbc.queryForObject(
            "SELECT count(*) FROM pastoral_care_records WHERE status IN ('OPEN','FOLLOW_UP_REQUIRED','IN_PROGRESS') AND created_by = ?",
            Long.class,
            actorId
        );
        List<Map<String, Object>> recentMembers = jdbc.query(
                """
                SELECT id, member_number, first_name, middle_name, last_name, gender,
                       phone, email, birth_date, district, status, joined_at
                FROM members WHERE archived_at IS NULL
                ORDER BY created_at DESC LIMIT 5
                """,
                (rs, index) -> {
                    UUID id = rs.getObject("id", UUID.class);
                    Map<String, Object> member = new LinkedHashMap<>();
                    member.put("id", id);
                    member.put("memberNumber", rs.getString("member_number"));
                    member.put("firstName", rs.getString("first_name"));
                    member.put("middleName", rs.getString("middle_name"));
                    member.put("lastName", rs.getString("last_name"));
                    member.put("gender", rs.getString("gender"));
                    member.put("phone", rs.getString("phone"));
                    member.put("email", rs.getString("email"));
                    member.put("birthDate", rs.getDate("birth_date") == null ? null : rs.getDate("birth_date").toLocalDate().toString());
                    member.put("district", rs.getString("district"));
                    member.put("ministryNames", jdbc.query(
                        """
                        SELECT m.name FROM ministry_members mm
                        JOIN ministries m ON m.id = mm.ministry_id
                        WHERE mm.member_id = ? AND mm.status = 'ACTIVE' AND m.status = 'ACTIVE'
                        ORDER BY m.name
                        """,
                        (ministryResult, ministryIndex) -> ministryResult.getString(1),
                        id
                    ));
                    member.put("status", rs.getString("status"));
                    member.put("joinedAt", rs.getDate("joined_at") == null ? null : rs.getDate("joined_at").toLocalDate().toString());
                    return member;
                }
            );
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalMembers", total);
        summary.put("activeMembers", active);
        summary.put("inactiveMembers", inactive);
        summary.put("pendingMembers", pending);
        summary.put("visitors", visitors);
        summary.put("children", children);
        summary.put("youth", youth);
        summary.put("ministries", ministries);
        summary.put("demographics", demographics);
        summary.put("pastoralCases", pastoralCases);
        summary.put("recentMembers", recentMembers);
        return summary;
    }

    private long count(String sql) {
        Long value = jdbc.queryForObject(sql, Long.class);
        return value == null ? 0 : value;
    }
}
