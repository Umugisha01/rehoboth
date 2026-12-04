package org.itorerolink.api.member;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.sql.Date;
import java.time.LocalDate;
import java.time.Year;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/members")
public class MemberController {
    private final JdbcTemplate jdbc;

    private static final RowMapper<MemberRow> MEMBER_MAPPER = (rs, row) -> new MemberRow(
        rs.getObject("id", UUID.class),
        rs.getString("member_number"),
        rs.getString("first_name"),
        rs.getString("middle_name"),
        rs.getString("last_name"),
        rs.getString("gender"),
        rs.getString("phone"),
        rs.getString("email"),
        rs.getObject("birth_date", LocalDate.class),
        rs.getString("district"),
        rs.getString("status"),
        rs.getObject("joined_at", LocalDate.class)
    );

    public MemberController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    MemberPage list(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "") String gender,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page must be non-negative and size must be between 1 and 100.");
        }
        if (!status.isBlank() && !List.of("ACTIVE", "INACTIVE", "PENDING", "TRANSFERRED", "DECEASED", "SUSPENDED").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Membership status is not valid.");
        }
        if (!gender.isBlank() && !List.of("MALE", "FEMALE", "OTHER", "UNSPECIFIED").contains(gender)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Gender filter is not valid.");
        }
        String normalizedSearch = search.trim();
        String searchPattern = "%" + escapeLike(normalizedSearch) + "%";
        String statusFilter = status.isBlank() ? null : status;
        String filter = """
            FROM members m
            WHERE m.archived_at IS NULL
              AND (CAST(? AS varchar) IS NULL OR m.status = ?)
              AND (CAST(? AS varchar) IS NULL OR m.gender = ?)
              AND (? = '%%' OR m.first_name ILIKE ? ESCAPE E'\\'
                   OR m.middle_name ILIKE ? ESCAPE E'\\'
                   OR m.last_name ILIKE ? ESCAPE E'\\'
                   OR m.member_number ILIKE ? ESCAPE E'\\'
                   OR COALESCE(m.phone, '') ILIKE ? ESCAPE E'\\'
                   OR COALESCE(m.email, '') ILIKE ? ESCAPE E'\\')
            """;
        Long total = jdbc.queryForObject(
            "SELECT count(*) " + filter,
            Long.class,
            statusFilter, statusFilter,
            gender.isBlank() ? null : gender, gender.isBlank() ? null : gender,
            searchPattern, searchPattern, searchPattern, searchPattern, searchPattern, searchPattern, searchPattern
        );
        List<MemberRow> rows = jdbc.query(
            "SELECT m.id, m.member_number, m.first_name, m.middle_name, m.last_name, m.gender, m.phone, m.email, m.birth_date, m.district, m.status, m.joined_at " +
            filter + " ORDER BY m.created_at DESC, m.id LIMIT ? OFFSET ?",
            MEMBER_MAPPER,
            statusFilter, statusFilter,
            gender.isBlank() ? null : gender, gender.isBlank() ? null : gender,
            searchPattern, searchPattern, searchPattern, searchPattern, searchPattern, searchPattern, searchPattern,
            size, (long) page * size
        );
        List<MemberResponse> records = rows.stream().map(this::response).toList();
        long count = total == null ? 0 : total;
        return new MemberPage(records, count, (int) Math.ceil((double) count / size), page, size);
    }

    @GetMapping("/{id}/profile")
    MemberProfile profile(@PathVariable UUID id) {
        List<MemberDetails> members = jdbc.query("""
            SELECT mbr.id, mbr.member_number, mbr.first_name, mbr.middle_name,
                   mbr.last_name, mbr.gender, mbr.birth_date,
                   mbr.phone, mbr.alternative_phone, mbr.email, mbr.marital_status,
                   mbr.occupation, mbr.education_level, mbr.nationality, mbr.province,
                   mbr.district, mbr.sector, mbr.cell, mbr.village, mbr.street_address,
                   mbr.previous_church, mbr.converted_at, mbr.baptized, mbr.baptism_date,
                   mbr.baptism_location, mbr.status, mbr.joined_at, mbr.pastor_id,
                   concat_ws(' ', pastor.first_name, pastor.last_name) AS pastor_name,
                   mbr.notes, mbr.created_at
            FROM members mbr
            LEFT JOIN members pastor ON pastor.id = mbr.pastor_id
            WHERE mbr.id = ? AND mbr.archived_at IS NULL
            """, (rs, row) -> new MemberDetails(
                rs.getObject("id", UUID.class), rs.getString("member_number"),
                rs.getString("first_name"), rs.getString("middle_name"), rs.getString("last_name"),
                rs.getString("gender"), rs.getObject("birth_date", LocalDate.class),
                rs.getString("phone"), rs.getString("alternative_phone"), rs.getString("email"),
                rs.getString("marital_status"), rs.getString("occupation"), rs.getString("education_level"),
                rs.getString("nationality"), rs.getString("province"), rs.getString("district"),
                rs.getString("sector"), rs.getString("cell"), rs.getString("village"),
                rs.getString("street_address"), rs.getString("previous_church"),
                rs.getObject("converted_at", LocalDate.class), (Boolean) rs.getObject("baptized"),
                rs.getObject("baptism_date", LocalDate.class), rs.getString("baptism_location"),
                rs.getString("status"), rs.getObject("joined_at", LocalDate.class),
                rs.getObject("pastor_id", UUID.class), rs.getString("pastor_name"), rs.getString("notes"),
                rs.getTimestamp("created_at").toInstant().toString()
            ), id);
        if (members.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Member was not found.");
        }

        return new MemberProfile(
            members.get(0),
            jdbc.query("""
                SELECT mm.id, m.id AS ministry_id, m.ministry_code, m.name AS ministry_name,
                       mm.role, mm.status, mm.assignment_status, mm.joined_at, mm.left_at,
                       mm.left_reason, mm.notes, parent.name AS parent_name
                FROM ministry_members mm
                JOIN ministries m ON m.id = mm.ministry_id
                LEFT JOIN ministries parent ON parent.id = m.parent_ministry_id
                WHERE mm.member_id = ?
                ORDER BY mm.joined_at DESC, m.name
                """, (rs, row) -> new MinistryMembership(
                    rs.getObject("id", UUID.class), rs.getObject("ministry_id", UUID.class),
                    rs.getString("ministry_code"), rs.getString("ministry_name"),
                    rs.getString("parent_name"), rs.getString("role"), rs.getString("status"),
                    rs.getString("assignment_status"), rs.getObject("joined_at", LocalDate.class),
                    rs.getObject("left_at", LocalDate.class), rs.getString("left_reason"),
                    rs.getString("notes")
                ), id),
            jdbc.query("""
                SELECT m.name AS ministry_name, f.label,
                       COALESCE(v.value #>> '{}', v.value::text) AS value
                FROM ministry_custom_field_values v
                JOIN ministry_custom_fields f ON f.id = v.field_id
                JOIN ministries m ON m.id = v.ministry_id
                WHERE v.member_id = ?
                ORDER BY m.name, f.sort_order, f.label
                """, (rs, row) -> new MinistryCustomFieldValue(
                    rs.getString("ministry_name"), rs.getString("label"), rs.getString("value")
                ), id),
            jdbc.query("""
                SELECT ml.id, m.name AS ministry_name, mr.name AS position,
                       ml.responsibilities, ml.starts_on, ml.ends_on, ml.status, ml.notes
                FROM ministry_leadership ml
                JOIN ministries m ON m.id = ml.ministry_id
                JOIN ministry_roles mr ON mr.id = ml.role_id
                WHERE ml.member_id = ?
                ORDER BY ml.starts_on DESC, m.name
                """, (rs, row) -> new LeadershipHistory(
                    rs.getObject("id", UUID.class), rs.getString("ministry_name"),
                    rs.getString("position"), rs.getString("responsibilities"),
                    rs.getObject("starts_on", LocalDate.class), rs.getObject("ends_on", LocalDate.class),
                    rs.getString("status"), rs.getString("notes")
                ), id),
            jdbc.query("""
                SELECT mgm.group_id, g.name AS group_name, m.name AS ministry_name,
                       mgm.role, mgm.status, mgm.joined_at, mgm.left_at
                FROM ministry_group_members mgm
                JOIN ministry_groups g ON g.id = mgm.group_id
                JOIN ministries m ON m.id = g.ministry_id
                WHERE mgm.member_id = ?
                ORDER BY mgm.joined_at DESC, g.name
                """, (rs, row) -> new GroupMembership(
                    rs.getObject("group_id", UUID.class), rs.getString("group_name"),
                    rs.getString("ministry_name"), rs.getString("role"), rs.getString("status"),
                    rs.getObject("joined_at", LocalDate.class), rs.getObject("left_at", LocalDate.class)
                ), id),
            jdbc.query("""
                SELECT DISTINCT a.id, m.name AS ministry_name, a.name, a.activity_type,
                       a.description, a.starts_at, a.ends_at, a.location, a.status
                FROM ministry_activities a
                JOIN ministries m ON m.id = a.ministry_id
                JOIN ministry_members mm ON mm.ministry_id = m.id AND mm.member_id = ?
                UNION ALL
                SELECT DISTINCT ya.id, 'Urubyiruko' AS ministry_name, ya.name, ya.activity_type,
                       ya.description, ya.starts_at, ya.ends_at, ya.location, ya.status
                FROM youth_activities ya
                JOIN youth_profiles yp ON yp.member_id = ?
                LEFT JOIN youth_activity_participants yap
                    ON yap.activity_id = ya.id AND yap.member_id = yp.member_id
                WHERE yap.member_id IS NOT NULL OR (yp.group_id IS NOT NULL AND yp.group_id = ya.group_id)
                ORDER BY starts_at DESC
                """,
                (rs, row) -> new MinistryActivity(
                    rs.getObject("id", UUID.class), rs.getString("ministry_name"),
                    rs.getString("name"), rs.getString("activity_type"), rs.getString("description"),
                    rs.getTimestamp("starts_at").toInstant().toString(),
                    rs.getTimestamp("ends_at") == null ? null : rs.getTimestamp("ends_at").toInstant().toString(),
                    rs.getString("location"), rs.getString("status")
                ), id, id),
            jdbc.query("""
                SELECT ar.id, m.name AS ministry_name, s.title, s.session_at,
                       s.location, ar.attendance_status, ar.notes
                FROM ministry_attendance_records ar
                JOIN ministry_attendance_sessions s ON s.id = ar.session_id
                JOIN ministries m ON m.id = s.ministry_id
                WHERE ar.member_id = ?
                UNION ALL
                SELECT yar.id, 'Urubyiruko' AS ministry_name, ys.title, ys.session_at,
                       ys.location, yar.attendance_status, yar.notes
                FROM youth_attendance_records yar
                JOIN youth_attendance_sessions ys ON ys.id = yar.session_id
                WHERE yar.member_id = ?
                ORDER BY session_at DESC
                """,
                (rs, row) -> new MinistryAttendance(
                    rs.getObject("id", UUID.class), rs.getString("ministry_name"),
                    rs.getString("title"), rs.getTimestamp("session_at").toInstant().toString(),
                    rs.getString("location"), rs.getString("attendance_status"), rs.getString("notes")
                ), id, id),
            jdbc.query("""
                SELECT previous_status, new_status, changed_at, reason
                FROM member_status_history
                WHERE member_id = ?
                ORDER BY changed_at DESC
                """, (rs, row) -> new StatusChange(
                    rs.getString("previous_status"), rs.getString("new_status"),
                    rs.getTimestamp("changed_at").toInstant().toString(), rs.getString("reason")
                ), id),
            jdbc.query("""
                SELECT h.id, h.household_name, hm.relationship, hm.is_head,
                       h.address, h.district, h.primary_phone
                FROM household_members hm
                JOIN households h ON h.id = hm.household_id
                WHERE hm.member_id = ?
                ORDER BY hm.is_head DESC, h.household_name
                """, (rs, row) -> new HouseholdLink(
                    rs.getObject("id", UUID.class), rs.getString("household_name"),
                    rs.getString("relationship"), rs.getBoolean("is_head"),
                    rs.getString("address"), rs.getString("district"), rs.getString("primary_phone")
                ), id),
            jdbc.query("""
                SELECT skill_name, willing_to_volunteer
                FROM member_skills
                WHERE member_id = ?
                ORDER BY skill_name
                """, (rs, row) -> new MemberSkill(
                    rs.getString("skill_name"), rs.getBoolean("willing_to_volunteer")
                ), id),
            jdbc.query("""
                SELECT yp.group_name, yg.name AS youth_group, yp.joined_at, yp.school,
                       yp.education_level, yp.occupation, yp.leadership_position, yp.status
                FROM youth_profiles yp
                LEFT JOIN youth_groups yg ON yg.id = yp.group_id
                WHERE yp.member_id = ?
                """, (rs, row) -> new YouthDetails(
                    rs.getString("group_name"), rs.getString("youth_group"),
                    rs.getObject("joined_at", LocalDate.class), rs.getString("school"),
                    rs.getString("education_level"), rs.getString("occupation"),
                    rs.getString("leadership_position"), rs.getString("status")
                ), id).stream().findFirst().orElse(null),
            jdbc.query("""
                SELECT p.name AS program_name, p.program_type, e.status,
                       e.enrolled_at, e.completed_at
                FROM youth_enrollment e
                JOIN youth_programs p ON p.id = e.program_id
                WHERE e.member_id = ?
                ORDER BY e.enrolled_at DESC, p.name
                """, (rs, row) -> new YouthProgramEnrollment(
                    rs.getString("program_name"), rs.getString("program_type"),
                    rs.getString("status"), rs.getObject("enrolled_at", LocalDate.class),
                    rs.getObject("completed_at", LocalDate.class)
                ), id)
        );
    }

    @PostMapping
    @Transactional
    MemberResponse create(@Valid @RequestBody MemberInput input, Authentication authentication) {
        String email = clean(input.email());
        String phone = clean(input.phone());
        if (email != null) {
            Integer duplicates = jdbc.queryForObject(
                "SELECT count(*) FROM members WHERE archived_at IS NULL AND lower(email) = lower(?)",
                Integer.class,
                email
            );
            if (duplicates != null && duplicates > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A member with this email already exists.");
            }
        }

        UUID id = UUID.randomUUID();
        String memberNumber = "GL-" + Year.now() + "-" + id.toString().substring(0, 8).toUpperCase();
        UUID userId = jdbc.query(
            "SELECT id FROM app_users WHERE lower(email) = lower(?)",
            result -> result.next() ? result.getObject(1, UUID.class) : null,
            authentication.getName()
        );
        jdbc.update("""
            INSERT INTO members (
                id, member_number, first_name, middle_name, last_name, gender,
                birth_date, phone, email, district, status, joined_at, registered_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            id, memberNumber, input.firstName().trim(), clean(input.middleName()), input.lastName().trim(),
            input.gender(), sqlDate(input.birthDate()), phone, email, clean(input.district()),
            input.status(), sqlDate(input.joinedAt()), userId
        );
        jdbc.update(
            "INSERT INTO member_status_history (member_id, new_status, changed_by, reason) VALUES (?, ?, ?, 'Initial registration')",
            id, input.status(), userId
        );
        if (input.ministryNames() != null) {
            for (String ministryName : input.ministryNames()) {
                if (ministryName == null || ministryName.isBlank()) continue;
                UUID ministryId = jdbc.query(
                    "SELECT id FROM ministries WHERE lower(name) = lower(?) AND archived_at IS NULL",
                    result -> result.next() ? result.getObject(1, UUID.class) : null,
                    ministryName.trim()
                );
                if (ministryId == null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Ministry '" + ministryName.trim() + "' was not found.");
                }
                jdbc.update("""
                    INSERT INTO ministry_members (
                        id, ministry_id, member_id, role, status, assignment_status, joined_at, assigned_by
                    ) VALUES (?, ?, ?, 'Member', 'ACTIVE', 'ACTIVE', COALESCE(?, CURRENT_DATE), ?)
                    ON CONFLICT (ministry_id, member_id, joined_at) DO NOTHING
                    """,
                    UUID.randomUUID(), ministryId, id, sqlDate(input.joinedAt()), userId
                );
            }
        }
        jdbc.update(
            "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES (?, 'MEMBER_CREATED', 'MEMBER', ?)",
            userId, id
        );
        MemberRow created = jdbc.queryForObject(
            "SELECT id, member_number, first_name, middle_name, last_name, gender, phone, email, birth_date, district, status, joined_at FROM members WHERE id = ?",
            MEMBER_MAPPER, id
        );
        return response(created);
    }

    private MemberResponse response(MemberRow row) {
        List<String> ministryNames = jdbc.query(
            """
            SELECT m.name
            FROM ministry_members mm
            JOIN ministries m ON m.id = mm.ministry_id
            WHERE mm.member_id = ? AND mm.status = 'ACTIVE' AND m.status = 'ACTIVE'
            ORDER BY m.name
            """,
            (rs, index) -> rs.getString(1),
            row.id()
        );
        return new MemberResponse(
            row.id(), row.memberNumber(), row.firstName(), row.middleName(), row.lastName(),
            row.gender(), row.phone(), row.email(), row.birthDate(), row.district(),
            ministryNames, row.status(), row.joinedAt()
        );
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static String clean(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }

    private static Date sqlDate(LocalDate date) {
        return date == null ? null : Date.valueOf(date);
    }

    private record MemberRow(
        UUID id, String memberNumber, String firstName, String middleName, String lastName,
        String gender, String phone, String email, LocalDate birthDate, String district,
        String status, LocalDate joinedAt
    ) {}

    record MemberInput(
        @NotBlank @Size(max = 80) String firstName,
        @Size(max = 80) String middleName,
        @NotBlank @Size(max = 80) String lastName,
        @Pattern(regexp = "MALE|FEMALE|OTHER|UNSPECIFIED") String gender,
        LocalDate birthDate,
        @Size(max = 30) String phone,
        @Email @Size(max = 254) String email,
        @Size(max = 100) String district,
        @Pattern(regexp = "ACTIVE|INACTIVE|PENDING|TRANSFERRED|DECEASED|SUSPENDED") String status,
        LocalDate joinedAt,
        List<String> ministryNames
    ) {
        MemberInput {
            if (gender == null) gender = "UNSPECIFIED";
            if (status == null) status = "ACTIVE";
        }
    }

    record MemberResponse(
        UUID id, String memberNumber, String firstName, String middleName, String lastName,
        String gender, String phone, String email, LocalDate birthDate, String district,
        List<String> ministryNames, String status, LocalDate joinedAt
    ) {}

    record MemberPage(
        List<MemberResponse> content, long totalElements, int totalPages, int number, int size
    ) {}

    record MemberDetails(
        UUID id, String memberNumber, String firstName, String middleName, String lastName,
        String gender, LocalDate birthDate, String phone, String alternativePhone, String email,
        String maritalStatus, String occupation, String educationLevel, String nationality,
        String province, String district, String sector, String cell, String village,
        String streetAddress, String previousChurch, LocalDate convertedAt, Boolean baptized,
        LocalDate baptismDate, String baptismLocation, String status, LocalDate joinedAt,
        UUID pastorId, String pastorName, String notes, String registeredAt
    ) {}

    record MemberProfile(
        MemberDetails member, List<MinistryMembership> ministries,
        List<MinistryCustomFieldValue> ministryCustomFields,
        List<LeadershipHistory> leadership, List<GroupMembership> groups,
        List<MinistryActivity> activities, List<MinistryAttendance> attendance,
        List<StatusChange> statusHistory, List<HouseholdLink> households,
        List<MemberSkill> skills, YouthDetails youth,
        List<YouthProgramEnrollment> youthPrograms
    ) {}

    record MinistryCustomFieldValue(String ministryName, String label, String value) {}

    record YouthProgramEnrollment(
        String programName, String programType, String status, LocalDate enrolledAt, LocalDate completedAt
    ) {}
    record MinistryMembership(
        UUID assignmentId, UUID ministryId, String ministryCode, String ministryName,
        String parentName, String role, String status, String assignmentStatus,
        LocalDate joinedAt, LocalDate leftAt, String leftReason, String notes
    ) {}

    record LeadershipHistory(
        UUID id, String ministryName, String position, String responsibilities,
        LocalDate startsOn, LocalDate endsOn, String status, String notes
    ) {}

    record GroupMembership(
        UUID groupId, String groupName, String ministryName, String role,
        String status, LocalDate joinedAt, LocalDate leftAt
    ) {}

    record MinistryActivity(
        UUID id, String ministryName, String name, String activityType, String description,
        String startsAt, String endsAt, String location, String status
    ) {}

    record MinistryAttendance(
        UUID id, String ministryName, String title, String sessionAt,
        String location, String attendanceStatus, String notes
    ) {}

    record StatusChange(String previousStatus, String newStatus, String changedAt, String reason) {}

    record HouseholdLink(
        UUID id, String name, String relationship, boolean head,
        String address, String district, String phone
    ) {}

    record MemberSkill(String name, boolean willingToVolunteer) {}

    record YouthDetails(
        String groupName, String youthGroup, LocalDate joinedAt, String school,
        String educationLevel, String occupation, String leadershipPosition, String status
    ) {}
}
