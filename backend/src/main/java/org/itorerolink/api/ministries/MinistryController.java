package org.itorerolink.api.ministries;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/ministries")
public class MinistryController {
    private final JdbcTemplate jdbc;

    public MinistryController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    List<Map<String, Object>> list(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "") String type,
        Authentication authentication
    ) {
        String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
        List<UUID> visible = visibleMinistryIds(authentication);
        List<Map<String, Object>> rows = jdbc.query("""
            SELECT m.*, p.name AS parent_name,
                   (SELECT count(*) FROM ministries s WHERE s.parent_ministry_id = m.id AND s.archived_at IS NULL) AS subministries,
                   (SELECT count(DISTINCT ml.member_id) FROM ministry_leadership ml
                    WHERE ml.ministry_id = m.id AND ml.status = 'ACTIVE') AS leader_count
            FROM ministries m
            LEFT JOIN ministries p ON p.id = m.parent_ministry_id
            WHERE m.archived_at IS NULL
              AND (CAST(? AS text) IS NULL OR lower(m.status) = lower(?))
              AND (CAST(? AS text) IS NULL OR lower(m.ministry_type) = lower(?))
              AND (lower(m.name) LIKE ? OR lower(COALESCE(m.description,'')) LIKE ?)
            ORDER BY m.name
            """,
            (rs, index) -> {
                Map<String, Object> row = new LinkedHashMap<>();
                UUID id = rs.getObject("id", UUID.class);
                row.put("id", id);
                row.put("code", rs.getString("ministry_code"));
                row.put("name", rs.getString("name"));
                row.put("shortName", rs.getString("short_name"));
                row.put("description", rs.getString("description"));
                row.put("category", rs.getString("category"));
                row.put("type", rs.getString("ministry_type"));
                row.put("parentMinistryId", rs.getObject("parent_ministry_id", UUID.class));
                row.put("parentName", rs.getString("parent_name"));
                row.put("icon", rs.getString("icon"));
                row.put("coverImageUrl", rs.getString("cover_image_url"));
                row.put("establishedAt", dateString(rs.getDate("established_at")));
                row.put("status", rs.getString("status"));
                row.put("meetingDay", rs.getString("meeting_day"));
                row.put("meetingTime", rs.getString("meeting_time"));
                row.put("location", rs.getString("location"));
                row.put("contactPhone", rs.getString("contact_phone"));
                row.put("contactEmail", rs.getString("contact_email"));
                row.put("objectives", rs.getString("objectives"));
                row.put("notes", rs.getString("notes"));
                row.put("membershipSettings", rs.getString("membership_settings"));
                row.put("subministries", rs.getInt("subministries"));
                row.put("leaderCount", rs.getInt("leader_count"));
                row.put("memberCount", ministryMemberCount(id));
                row.put("activeMemberCount", ministryActiveMemberCount(id));
                return row;
            },
            status.isBlank() ? null : status.toUpperCase(), status.isBlank() ? null : status.toUpperCase(),
            type.isBlank() ? null : type.toUpperCase(), type.isBlank() ? null : type.toUpperCase(),
            normalized, normalized
        );
        if (isAdmin(authentication) || visible == null) return rows;
        Set<UUID> allowed = new HashSet<>(visible);
        return rows.stream().filter(row -> allowed.contains(row.get("id"))).toList();
    }

    @GetMapping("/{id}")
    Map<String, Object> get(@PathVariable UUID id, Authentication authentication) {
        requireView(id, authentication);
        Map<String, Object> ministry = list("", "", "", authentication).stream()
            .filter(row -> id.equals(row.get("id"))).findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ministry was not found."));
        ministry.put("subministries", jdbc.query("""
            SELECT id, name, ministry_code, description, status
            FROM ministries WHERE parent_ministry_id = ? AND archived_at IS NULL
            ORDER BY name
            """, (rs, index) -> Map.of(
                "id", rs.getObject("id", UUID.class),
                "code", rs.getString("ministry_code"),
                "name", rs.getString("name"),
                "description", rs.getString("description"),
                "status", rs.getString("status")
            ), id));
        ministry.put("customFields", customFields(id));
        return ministry;
    }

    @PostMapping
    @Transactional
    Map<String, Object> create(@Valid @RequestBody MinistryInput input, Authentication authentication) {
        requireAdmin(authentication);
        validateParent(input.type(), input.parentMinistryId());
        UUID id = UUID.randomUUID();
        UUID actor = actorId(authentication);
        jdbc.update("""
            INSERT INTO ministries (id,ministry_code,name,short_name,description,category,ministry_type,
              parent_ministry_id,icon,cover_image_url,established_at,status,meeting_day,meeting_time,
              location,contact_phone,contact_email,objectives,notes,membership_settings)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CAST(? AS jsonb))
            """,
            id, input.code().trim().toUpperCase(), input.name().trim(), clean(input.shortName()),
            clean(input.description()), clean(input.category()), input.type() == null ? "MINISTRY" : input.type(),
            input.parentMinistryId(), clean(input.icon()), clean(input.coverImageUrl()),
            input.establishedAt(), input.status() == null ? "ACTIVE" : input.status(),
            clean(input.meetingDay()), input.meetingTime(), clean(input.location()),
            clean(input.contactPhone()), clean(input.contactEmail()), clean(input.objectives()),
            clean(input.notes()), membershipJson(input)
        );
        audit(id, actor, "MINISTRY_CREATED", "MINISTRY", id, Map.of("name", input.name()));
        return get(id, authentication);
    }

    @PutMapping("/{id}")
    @Transactional
    Map<String, Object> update(@PathVariable UUID id, @Valid @RequestBody MinistryInput input, Authentication authentication) {
        requireManage(id, authentication);
        if (id.equals(input.parentMinistryId())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A ministry cannot be its own parent.");
        validateParent(input.type(), input.parentMinistryId());
        UUID actor = actorId(authentication);
        int updated = jdbc.update("""
            UPDATE ministries SET ministry_code=?, name=?, short_name=?, description=?, category=?,
              ministry_type=?, parent_ministry_id=?, icon=?, cover_image_url=?, established_at=?,
              status=?, meeting_day=?, meeting_time=?, location=?, contact_phone=?, contact_email=?,
              objectives=?, notes=?, membership_settings=CAST(? AS jsonb), updated_at=now()
            WHERE id=? AND archived_at IS NULL
            """,
            input.code().trim().toUpperCase(), input.name().trim(), clean(input.shortName()),
            clean(input.description()), clean(input.category()), input.type() == null ? "MINISTRY" : input.type(),
            input.parentMinistryId(), clean(input.icon()), clean(input.coverImageUrl()),
            input.establishedAt(), input.status() == null ? "ACTIVE" : input.status(),
            clean(input.meetingDay()), input.meetingTime(), clean(input.location()),
            clean(input.contactPhone()), clean(input.contactEmail()), clean(input.objectives()),
            clean(input.notes()), membershipJson(input), id
        );
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Ministry was not found.");
        audit(id, actor, "MINISTRY_UPDATED", "MINISTRY", id, Map.of("name", input.name()));
        return get(id, authentication);
    }

    @PostMapping("/{id}/archive")
    @Transactional
    Map<String, String> archive(@PathVariable UUID id, Authentication authentication) {
        requireAdmin(authentication);
        UUID actor = actorId(authentication);
        jdbc.update("UPDATE ministries SET status='ARCHIVED', archived_at=now(), updated_at=now() WHERE id=?", id);
        audit(id, actor, "MINISTRY_ARCHIVED", "MINISTRY", id, Map.of());
        return Map.of("status", "archived");
    }

    @GetMapping("/{id}/members")
    List<Map<String, Object>> members(@PathVariable UUID id, Authentication authentication) {
        requireView(id, authentication);
        return jdbc.query("""
            SELECT mm.id, m.id AS member_id, m.member_number, m.first_name, m.middle_name, m.last_name,
                   m.gender, m.phone, m.email, mm.role, mm.assignment_status, mm.joined_at, mm.left_at,
                   mm.left_reason, mm.notes, mm.assigned_by, false AS inherited
            FROM ministry_members mm JOIN members m ON m.id=mm.member_id
            WHERE mm.ministry_id=? AND m.archived_at IS NULL
            UNION ALL
            SELECT mm.id, m.id AS member_id, m.member_number, m.first_name, m.middle_name, m.last_name,
                   m.gender, m.phone, m.email, mm.role, mm.assignment_status, mm.joined_at, mm.left_at,
                   mm.left_reason, mm.notes, mm.assigned_by, true AS inherited
            FROM ministries child
            JOIN ministry_members mm ON mm.ministry_id=child.id
            JOIN members m ON m.id=mm.member_id
            WHERE child.parent_ministry_id=? AND m.archived_at IS NULL
              AND mm.assignment_status='ACTIVE'
              AND NOT EXISTS (
                SELECT 1 FROM ministry_members direct
                WHERE direct.ministry_id=? AND direct.member_id=mm.member_id
                  AND direct.assignment_status='ACTIVE'
              )
            ORDER BY last_name, first_name
            """,
            (rs, index) -> memberAssignment(rs),
            id, id, id
        );
    }

    @PostMapping("/{id}/members")
    @Transactional
    Map<String, Object> assignMembers(@PathVariable UUID id, @Valid @RequestBody MemberAssignmentInput input, Authentication authentication) {
        requireManage(id, authentication);
        UUID actor = actorId(authentication);
        if (input.memberIds().isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one member.");
        int assignedCount = 0;
        for (UUID memberId : input.memberIds()) {
            if (memberId == null) continue;
            Integer exists = jdbc.queryForObject(
                "SELECT count(*) FROM members WHERE id=? AND archived_at IS NULL", Integer.class, memberId);
            if (exists == null || exists == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected member was not found.");
            Integer active = jdbc.queryForObject(
                "SELECT count(*) FROM ministry_members WHERE ministry_id=? AND member_id=? AND assignment_status='ACTIVE'",
                Integer.class, id, memberId
            );
            if (active != null && active > 0) continue;
            jdbc.update("""
                INSERT INTO ministry_members(id,ministry_id,member_id,role,status,assignment_status,joined_at,assigned_by,left_at,left_reason,notes)
                VALUES (?,?,?,?, 'ACTIVE', 'ACTIVE', ?,?,NULL,NULL,?)
                """,
                UUID.randomUUID(), id, memberId, clean(input.role()) == null ? "Member" : clean(input.role()),
                input.joinedAt() == null ? LocalDate.now() : input.joinedAt(), actor, clean(input.notes())
            );
            assignedCount++;
        }
        audit(id, actor, "MINISTRY_MEMBERS_ASSIGNED", "MINISTRY", id,
            Map.of("memberCount", assignedCount));
        return Map.of("assigned", assignedCount);
    }

    @PatchMapping("/{id}/members/{assignmentId}")
    @Transactional
    Map<String, String> updateAssignment(@PathVariable UUID id, @PathVariable UUID assignmentId,
                                         @Valid @RequestBody AssignmentUpdateInput input,
                                         Authentication authentication) {
        requireManage(id, authentication);
        UUID actor = actorId(authentication);
        int updated = jdbc.update("""
            UPDATE ministry_members SET role=?, assignment_status=?, status=?,
              joined_at=COALESCE(?,joined_at), left_at=?, left_reason=?, notes=?
            WHERE id=? AND ministry_id=?
            """,
            clean(input.role()), input.status(), input.status(),
            input.joinedAt(), input.leftAt(), clean(input.leftReason()), clean(input.notes()),
            assignmentId, id
        );
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Membership assignment was not found.");
        audit(id, actor, "MINISTRY_MEMBERSHIP_UPDATED", "MINISTRY_MEMBERSHIP", assignmentId,
            Map.of("status", input.status()));
        return Map.of("status", "updated");
    }

    @GetMapping("/{id}/leadership")
    List<Map<String, Object>> leadership(@PathVariable UUID id, Authentication authentication) {
        requireView(id, authentication);
        return jdbc.query("""
            SELECT l.id,l.member_id,m.member_number,m.first_name,m.middle_name,m.last_name,
                   m.gender,m.phone,m.email,r.name AS role_name,l.responsibilities,l.starts_on,
                   l.ends_on,l.status,l.notes
            FROM ministry_leadership l
            JOIN ministry_roles r ON r.id=l.role_id
            JOIN members m ON m.id=l.member_id
            WHERE l.ministry_id=? ORDER BY l.status='ACTIVE' DESC,l.starts_on DESC
            """,
            (rs, index) -> {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("id", rs.getObject("id", UUID.class));
                row.put("memberId", rs.getObject("member_id", UUID.class));
                row.put("memberNumber", rs.getString("member_number"));
                row.put("name", join(rs.getString("first_name"), rs.getString("middle_name"), rs.getString("last_name")));
                row.put("phone", rs.getString("phone"));
                row.put("email", rs.getString("email"));
                row.put("position", rs.getString("role_name"));
                row.put("responsibilities", rs.getString("responsibilities"));
                row.put("startsOn", dateString(rs.getDate("starts_on")));
                row.put("endsOn", dateString(rs.getDate("ends_on")));
                row.put("status", rs.getString("status"));
                row.put("notes", rs.getString("notes"));
                return row;
            }, id
        );
    }

    @PostMapping("/{id}/leadership")
    @Transactional
    Map<String, Object> assignLeadership(@PathVariable UUID id, @Valid @RequestBody LeadershipInput input, Authentication authentication) {
        requireAdmin(authentication);
        UUID actor = actorId(authentication);
        Integer roleCount = jdbc.queryForObject("SELECT count(*) FROM ministry_roles WHERE name=?", Integer.class, input.position());
        if (roleCount == null || roleCount == 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown leadership position.");
        Integer memberCount = jdbc.queryForObject("SELECT count(*) FROM members WHERE id=? AND archived_at IS NULL", Integer.class, input.memberId());
        if (memberCount == null || memberCount == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Selected leader was not found.");
        UUID roleId = jdbc.queryForObject("SELECT id FROM ministry_roles WHERE name=?", UUID.class, input.position());
        UUID leadershipId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO ministry_leadership(id,ministry_id,member_id,role_id,responsibilities,starts_on,status,appointed_by,notes)
            VALUES(?,?,?,?,?,?,?,?,?)
            """,
            leadershipId, id, input.memberId(), roleId, clean(input.responsibilities()),
            input.startsOn() == null ? LocalDate.now() : input.startsOn(),
            "ACTIVE", actor, clean(input.notes())
        );
        audit(id, actor, "MINISTRY_LEADER_ASSIGNED", "MINISTRY_LEADERSHIP", leadershipId,
            Map.of("position", input.position()));
        return leadership(id, authentication).stream()
            .filter(row -> leadershipId.equals(row.get("id"))).findFirst()
            .orElse(Map.of("id", leadershipId));
    }

    @PatchMapping("/{id}/leadership/{leadershipId}")
    @Transactional
    Map<String, String> endLeadership(@PathVariable UUID id, @PathVariable UUID leadershipId,
                                      @RequestBody LeadershipUpdateInput input,
                                      Authentication authentication) {
        requireAdmin(authentication);
        UUID actor = actorId(authentication);
        int updated = jdbc.update("""
            UPDATE ministry_leadership SET status=?, ends_on=COALESCE(?,CURRENT_DATE),
              responsibilities=COALESCE(?,responsibilities), notes=COALESCE(?,notes), updated_at=now()
            WHERE id=? AND ministry_id=?
            """,
            input.status() == null ? "ENDED" : input.status(), input.endsOn(),
            clean(input.responsibilities()), clean(input.notes()), leadershipId, id
        );
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Leadership record was not found.");
        audit(id, actor, "MINISTRY_LEADERSHIP_UPDATED", "MINISTRY_LEADERSHIP", leadershipId, Map.of());
        return Map.of("status", "updated");
    }

    @GetMapping("/{id}/groups")
    List<Map<String, Object>> groups(@PathVariable UUID id, Authentication authentication) {
        requireView(id, authentication);
        return jdbc.query("""
            SELECT g.*, m.first_name,m.middle_name,m.last_name,
                   (SELECT count(*) FROM ministry_group_members gm WHERE gm.group_id=g.id AND gm.status='ACTIVE') member_count
            FROM ministry_groups g LEFT JOIN members m ON m.id=g.leader_id
            WHERE g.ministry_id=? ORDER BY g.name
            """,
            (rs, index) -> {
                Map<String,Object> row=new LinkedHashMap<>();
                row.put("id",rs.getObject("id",UUID.class)); row.put("name",rs.getString("name"));
                row.put("description",rs.getString("description")); row.put("leaderName",join(rs.getString("first_name"),rs.getString("middle_name"),rs.getString("last_name")));
                row.put("meetingSchedule",rs.getString("meeting_schedule")); row.put("location",rs.getString("location"));
                row.put("capacity",rs.getObject("capacity")); row.put("status",rs.getString("status"));
                row.put("memberCount",rs.getInt("member_count")); return row;
            }, id
        );
    }

    @PostMapping("/{id}/groups")
    @Transactional
    Map<String,Object> createGroup(@PathVariable UUID id,@Valid @RequestBody GroupInput input,Authentication authentication) {
        requireManage(id,authentication); UUID actor=actorId(authentication);
        UUID gid=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO ministry_groups(id,ministry_id,name,description,leader_id,meeting_schedule,location,capacity,status)
            VALUES(?,?,?,?,?,?,?,?,?)
            """,gid,id,input.name().trim(),clean(input.description()),input.leaderId(),
            clean(input.meetingSchedule()),clean(input.location()),input.capacity(),input.status()==null?"ACTIVE":input.status());
        audit(id,actor,"MINISTRY_GROUP_CREATED","MINISTRY_GROUP",gid,Map.of("name",input.name()));
        return Map.of("id",gid,"name",input.name(),"status",input.status()==null?"ACTIVE":input.status());
    }

    @GetMapping("/{id}/activities")
    List<Map<String,Object>> activities(@PathVariable UUID id,Authentication authentication) {
        requireView(id,authentication);
        return jdbc.query("""
            SELECT a.*,m.first_name,m.middle_name,m.last_name,
                   (SELECT count(*) FROM ministry_attendance_sessions s
                    JOIN ministry_attendance_records r ON r.session_id=s.id
                    WHERE s.activity_id=a.id AND r.attendance_status='PRESENT') attendance_count
            FROM ministry_activities a LEFT JOIN members m ON m.id=a.responsible_leader_id
            WHERE a.ministry_id=? ORDER BY a.starts_at DESC
            """,(rs,index)->{
                Map<String,Object> row=new LinkedHashMap<>();
                row.put("id",rs.getObject("id",UUID.class)); row.put("name",rs.getString("name"));
                row.put("description",rs.getString("description")); row.put("activityType",rs.getString("activity_type"));
                row.put("startsAt",rs.getTimestamp("starts_at")==null?null:rs.getTimestamp("starts_at").toInstant().toString());
                row.put("endsAt",rs.getTimestamp("ends_at")==null?null:rs.getTimestamp("ends_at").toInstant().toString());
                row.put("location",rs.getString("location")); row.put("responsibleLeader",join(rs.getString("first_name"),rs.getString("middle_name"),rs.getString("last_name")));
                row.put("capacity",rs.getObject("capacity")); row.put("status",rs.getString("status"));
                row.put("attendanceCount",rs.getInt("attendance_count")); return row;
            },id);
    }

    @PostMapping("/{id}/activities")
    @Transactional
    Map<String,Object> createActivity(@PathVariable UUID id,@Valid @RequestBody ActivityInput input,Authentication authentication) {
        requireManage(id,authentication); UUID actor=actorId(authentication); UUID aid=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO ministry_activities(id,ministry_id,name,description,activity_type,starts_at,ends_at,location,responsible_leader_id,capacity,status,created_by)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
            """,aid,id,input.name().trim(),clean(input.description()),clean(input.activityType()),
            Timestamp.from(input.startsAt().toInstant()), input.endsAt()==null?null:Timestamp.from(input.endsAt().toInstant()),
            clean(input.location()),input.responsibleLeaderId(),input.capacity(),
            input.status()==null?"PLANNED":input.status(),actor);
        audit(id,actor,"MINISTRY_ACTIVITY_CREATED","MINISTRY_ACTIVITY",aid,Map.of("name",input.name()));
        return Map.of("id",aid,"name",input.name(),"status",input.status()==null?"PLANNED":input.status());
    }

    @GetMapping("/{id}/attendance")
    List<Map<String,Object>> attendance(@PathVariable UUID id,Authentication authentication) {
        requireView(id,authentication);
        return jdbc.query("""
            SELECT s.id,s.title,s.session_at,s.location,s.status,
                   count(r.id) FILTER (WHERE r.attendance_status='PRESENT') present_count,
                   count(r.id) FILTER (WHERE r.attendance_status='ABSENT') absent_count,
                   count(r.id) FILTER (WHERE r.attendance_status='EXCUSED') excused_count,
                   count(r.id) FILTER (WHERE r.attendance_status='LATE') late_count
            FROM ministry_attendance_sessions s
            LEFT JOIN ministry_attendance_records r ON r.session_id=s.id
            WHERE s.ministry_id=? GROUP BY s.id ORDER BY s.session_at DESC
            """,(rs,index)->{
                Map<String,Object> row=new LinkedHashMap<>();
                row.put("id",rs.getObject("id",UUID.class)); row.put("title",rs.getString("title"));
                row.put("sessionAt",rs.getTimestamp("session_at").toInstant().toString()); row.put("location",rs.getString("location"));
                row.put("status",rs.getString("status")); row.put("present",rs.getInt("present_count"));
                row.put("absent",rs.getInt("absent_count")); row.put("excused",rs.getInt("excused_count")); row.put("late",rs.getInt("late_count"));
                return row;
            },id);
    }

    @PostMapping("/{id}/attendance")
    @Transactional
    Map<String,Object> recordAttendance(@PathVariable UUID id,@Valid @RequestBody AttendanceInput input,Authentication authentication) {
        requireManage(id,authentication); UUID actor=actorId(authentication); UUID sid=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO ministry_attendance_sessions(id,ministry_id,activity_id,title,session_at,location,status,created_by)
            VALUES(?,?,?,?,?,?, 'OPEN',?)
            """,sid,id,input.activityId(),input.title().trim(),Timestamp.from(input.sessionAt().toInstant()),clean(input.location()),actor);
        int saved=0;
        for(AttendanceRecordInput record:input.records()){
            jdbc.update("""
                INSERT INTO ministry_attendance_records(id,session_id,member_id,attendance_status,notes,recorded_by)
                VALUES(?,?,?,?,?,?)
                ON CONFLICT(session_id,member_id) DO UPDATE SET attendance_status=excluded.attendance_status,
                  notes=excluded.notes,recorded_by=excluded.recorded_by,recorded_at=now()
                """,UUID.randomUUID(),sid,record.memberId(),record.status(),clean(record.notes()),actor);
            saved++;
        }
        audit(id,actor,"MINISTRY_ATTENDANCE_RECORDED","MINISTRY_ATTENDANCE",sid,Map.of("recordCount",saved));
        return Map.of("id",sid,"recordCount",saved);
    }

    @GetMapping("/{id}/reports")
    Map<String,Object> reports(@PathVariable UUID id,Authentication authentication) {
        requireView(id,authentication);
        return Map.of(
            "totalMembers", ministryMemberCount(id),
            "activeMembers", ministryActiveMemberCount(id),
            "inactiveMembers", jdbc.queryForObject("""
                SELECT count(DISTINCT member_id) FROM ministry_members
                WHERE ministry_id=? AND assignment_status IN ('INACTIVE','SUSPENDED','ENDED')
                """,Integer.class,id),
            "leaders", jdbc.queryForObject("""
                SELECT count(*) FROM ministry_leadership WHERE ministry_id=? AND status='ACTIVE'
                """,Integer.class,id),
            "activities", jdbc.queryForObject("SELECT count(*) FROM ministry_activities WHERE ministry_id=?",Integer.class,id),
            "attendanceSessions", jdbc.queryForObject("SELECT count(*) FROM ministry_attendance_sessions WHERE ministry_id=?",Integer.class,id),
            "subministries", jdbc.queryForObject("SELECT count(*) FROM ministries WHERE parent_ministry_id=? AND archived_at IS NULL",Integer.class,id)
        );
    }

    @GetMapping("/{id}/custom-fields")
    List<Map<String,Object>> customFieldsEndpoint(@PathVariable UUID id,Authentication authentication) {
        requireView(id,authentication); return customFields(id);
    }

    @PostMapping("/{id}/custom-fields")
    @Transactional
    Map<String,Object> createCustomField(@PathVariable UUID id,@Valid @RequestBody CustomFieldInput input,Authentication authentication) {
        requireAdmin(authentication); UUID fid=UUID.randomUUID(); UUID actor=actorId(authentication);
        jdbc.update("""
            INSERT INTO ministry_custom_fields(id,ministry_id,field_key,label,field_type,options,required,sort_order,active)
            VALUES(?,?,?,?,?,CAST(? AS jsonb),?,?,true)
            """,fid,id,input.key().trim().toLowerCase(Locale.ROOT).replace(' ','_'),input.label().trim(),
            input.type().toUpperCase(), jsonOptions(input.options()),input.required(),input.sortOrder());
        audit(id,actor,"MINISTRY_CUSTOM_FIELD_CREATED","MINISTRY_CUSTOM_FIELD",fid,Map.of("label",input.label()));
        return Map.of("id",fid,"key",input.key(),"label",input.label(),"type",input.type());
    }

    private int ministryMemberCount(UUID id) {
        Integer direct=jdbc.queryForObject("SELECT count(DISTINCT member_id) FROM ministry_members WHERE ministry_id=? AND assignment_status='ACTIVE'",Integer.class,id);
        Integer children=jdbc.queryForObject("""
            SELECT count(DISTINCT mm.member_id) FROM ministries c
            JOIN ministry_members mm ON mm.ministry_id=c.id
            WHERE c.parent_ministry_id=? AND mm.assignment_status='ACTIVE'
              AND NOT EXISTS (
                SELECT 1 FROM ministry_members direct
                WHERE direct.ministry_id=? AND direct.member_id=mm.member_id
                  AND direct.assignment_status='ACTIVE'
              )
            """,Integer.class,id,id);
        return (direct==null?0:direct)+(children==null?0:children);
    }
    private int ministryActiveMemberCount(UUID id){return ministryMemberCount(id);}

    private List<Map<String,Object>> customFields(UUID id){
        return jdbc.query("""
            SELECT id,field_key,label,field_type,options,required,sort_order,active
            FROM ministry_custom_fields WHERE ministry_id=? AND active=true ORDER BY sort_order,label
            """,(rs,index)->{
                Map<String,Object> r=new LinkedHashMap<>(); r.put("id",rs.getObject("id",UUID.class));
                r.put("key",rs.getString("field_key"));r.put("label",rs.getString("label"));
                r.put("type",rs.getString("field_type"));r.put("options",rs.getString("options"));
                r.put("required",rs.getBoolean("required"));r.put("sortOrder",rs.getInt("sort_order"));
                return r;
            },id);
    }

    private Map<String,Object> memberAssignment(java.sql.ResultSet rs) throws java.sql.SQLException {
        Map<String,Object> r=new LinkedHashMap<>();
        r.put("assignmentId",rs.getObject("id",UUID.class)); r.put("memberId",rs.getObject("member_id",UUID.class));
        r.put("memberNumber",rs.getString("member_number")); r.put("name",join(rs.getString("first_name"),rs.getString("middle_name"),rs.getString("last_name")));
        r.put("gender",rs.getString("gender"));r.put("phone",rs.getString("phone"));r.put("email",rs.getString("email"));
        r.put("role",rs.getString("role"));r.put("status",rs.getString("assignment_status"));
        r.put("joinedAt",dateString(rs.getDate("joined_at")));r.put("leftAt",dateString(rs.getDate("left_at")));
        r.put("leftReason",rs.getString("left_reason"));r.put("notes",rs.getString("notes"));r.put("inherited",rs.getBoolean("inherited"));
        return r;
    }

    private void validateParent(String type,UUID parent){
        if ("SUBMINISTRY".equals(type) && parent==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A subministry requires a parent ministry.");
        if (parent!=null){
            Integer count=jdbc.queryForObject("SELECT count(*) FROM ministries WHERE id=? AND archived_at IS NULL",Integer.class,parent);
            if(count==null||count==0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Parent ministry was not found.");
        }
    }
    private void requireView(UUID id,Authentication authentication){
        if(isAdmin(authentication)||isPastor(authentication)||visibleMinistryIds(authentication)==null)return;
        if(!visibleMinistryIds(authentication).contains(id)) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"You do not have access to this ministry.");
    }
    private void requireManage(UUID id,Authentication authentication){if(isAdmin(authentication))return; requireView(id,authentication);}
    private void requireAdmin(Authentication authentication){
        if(!isAdmin(authentication))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Administrator access is required.");
    }
    private boolean isAdmin(Authentication authentication){return authentication!=null&&authentication.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_SUPER_ADMIN")||a.getAuthority().equals("ROLE_CHURCH_ADMIN")); }
    private boolean isPastor(Authentication authentication){return authentication!=null&&authentication.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_PASTOR")); }
    private List<UUID> visibleMinistryIds(Authentication authentication){
        if(authentication==null||isAdmin(authentication)||isPastor(authentication))return null;
        List<UUID> explicit=jdbc.query("SELECT ministry_id FROM user_ministry_permissions ump JOIN app_users u ON u.id=ump.user_id WHERE lower(u.email)=lower(?) AND ump.allowed=true",
            (rs,index)->rs.getObject("ministry_id",UUID.class),authentication.getName());
        List<UUID> led=jdbc.query("""
            SELECT DISTINCT ml.ministry_id FROM ministry_leadership ml
            JOIN members m ON m.id=ml.member_id
            JOIN app_users u ON lower(u.email)=lower(m.email)
            WHERE lower(u.email)=lower(?) AND ml.status='ACTIVE'
            """,(rs,index)->rs.getObject("ministry_id",UUID.class),authentication.getName());
        Set<UUID> ids=new HashSet<>(); ids.addAll(explicit);ids.addAll(led);return new ArrayList<>(ids);
    }
    private UUID actorId(Authentication authentication){
        if(authentication==null)return null;
        return jdbc.query("SELECT id FROM app_users WHERE lower(email)=lower(?)",
            result->result.next()?result.getObject(1,UUID.class):null,authentication.getName());
    }
    private void audit(UUID ministryId,UUID actor,String action,String entityType,UUID entityId,Map<String,Object> details){
        jdbc.update("""
            INSERT INTO ministry_audit_logs(ministry_id,actor_id,action,entity_type,entity_id,details)
            VALUES(?,?,?,?,?,CAST(? AS jsonb))
            """,ministryId,actor,action,entityType,entityId,jsonDetails(details));
        jdbc.update("""
            INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details)
            VALUES(?,?,?, ?,CAST(? AS jsonb))
            """,actor,action,entityType,entityId,jsonDetails(details));
    }
    private String jsonDetails(Map<String,Object> details){
        List<String> pairs=new ArrayList<>();
        details.forEach((key,value)->pairs.add("\""+key.replace("\"","\\\"")+"\":\""+String.valueOf(value).replace("\"","\\\"")+"\""));
        return "{"+String.join(",",pairs)+"}";
    }
    private String membershipJson(MinistryInput input){
        return "{\"allowMultipleMembers\":"+input.allowMultipleMembers()+",\"allowMemberMultipleMinistries\":"+input.allowMemberMultipleMinistries()+",\"requireApproval\":"+input.requireApproval()+",\"leadersManageRoster\":"+input.leadersManageRoster()+",\"allowRoleAssignment\":"+input.allowRoleAssignment()+",\"allowSubministries\":"+input.allowSubministries()+",\"allowMultipleLeaders\":"+input.allowMultipleLeaders()+"}";
    }
    private String jsonOptions(List<String> options){
        if(options==null||options.isEmpty())return "[]";
        return "[\""+String.join("\",\"",options.stream().map(v->v.replace("\"","\\\"")).toList())+"\"]";
    }
    private static String clean(String value){return value==null||value.isBlank()?null:value.trim();}
    private static String join(String...values){return Arrays.stream(values).filter(v->v!=null&&!v.isBlank()).reduce((a,b)->a+" "+b).orElse("");}
    private static String dateString(java.sql.Date value){return value==null?null:value.toLocalDate().toString();}

    public record MinistryInput(
        @NotBlank @Size(max=32) String code,
        @NotBlank @Size(max=120) String name,
        @Size(max=80) String shortName,
        @Size(max=5000) String description,
        @Size(max=80) String category,
        @Pattern(regexp="MINISTRY|PARENT|SUBMINISTRY") String type,
        UUID parentMinistryId,
        @Size(max=80) String icon,
        @Size(max=1000) String coverImageUrl,
        LocalDate establishedAt,
        @Pattern(regexp="ACTIVE|INACTIVE|ARCHIVED") String status,
        @Size(max=20) String meetingDay,
        LocalTime meetingTime,
        @Size(max=180) String location,
        @Size(max=30) String contactPhone,
        @Size(max=254) String contactEmail,
        @Size(max=5000) String objectives,
        @Size(max=5000) String notes,
        Boolean allowMultipleMembers,
        Boolean allowMemberMultipleMinistries,
        Boolean requireApproval,
        Boolean leadersManageRoster,
        Boolean allowRoleAssignment,
        Boolean allowSubministries,
        Boolean allowMultipleLeaders
    ) {
        public MinistryInput {
            if(type==null) type="MINISTRY"; if(status==null) status="ACTIVE";
            if(allowMultipleMembers==null) allowMultipleMembers=true;
            if(allowMemberMultipleMinistries==null) allowMemberMultipleMinistries=true;
            if(requireApproval==null) requireApproval=false;
            if(leadersManageRoster==null) leadersManageRoster=false;
            if(allowRoleAssignment==null) allowRoleAssignment=false;
            if(allowSubministries==null) allowSubministries=true;
            if(allowMultipleLeaders==null) allowMultipleLeaders=true;
        }
    }
    public record MemberAssignmentInput(List<UUID> memberIds,@Size(max=100) String role,LocalDate joinedAt,@Size(max=5000) String notes){}
    public record AssignmentUpdateInput(@Size(max=100) String role,@Pattern(regexp="ACTIVE|INACTIVE|PENDING|SUSPENDED|ENDED") String status,LocalDate joinedAt,LocalDate leftAt,@Size(max=500) String leftReason,@Size(max=5000) String notes){}
    public record LeadershipInput(@NotBlank UUID memberId,@NotBlank @Size(max=100) String position,@Size(max=5000) String responsibilities,LocalDate startsOn,@Size(max=5000) String notes){}
    public record LeadershipUpdateInput(@Pattern(regexp="ACTIVE|ENDED|SUSPENDED") String status,LocalDate endsOn,@Size(max=5000) String responsibilities,@Size(max=5000) String notes){}
    public record GroupInput(@NotBlank @Size(max=120) String name,@Size(max=5000) String description,UUID leaderId,@Size(max=180) String meetingSchedule,@Size(max=180) String location,Integer capacity,@Pattern(regexp="ACTIVE|INACTIVE|ARCHIVED") String status){}
    public record ActivityInput(@NotBlank @Size(max=180) String name,@Size(max=5000) String description,@Size(max=80) String activityType,@NotBlank OffsetDateTime startsAt,OffsetDateTime endsAt,@Size(max=180) String location,UUID responsibleLeaderId,Integer capacity,@Pattern(regexp="PLANNED|CONFIRMED|IN_PROGRESS|COMPLETED|CANCELLED") String status){}
    public record AttendanceInput(UUID activityId,@NotBlank @Size(max=180) String title,@NotBlank OffsetDateTime sessionAt,@Size(max=180) String location,List<AttendanceRecordInput> records){}
    public record AttendanceRecordInput(@NotBlank UUID memberId,@Pattern(regexp="PRESENT|ABSENT|EXCUSED|LATE") String status,@Size(max=5000) String notes){}
    public record CustomFieldInput(@NotBlank @Size(max=80) String key,@NotBlank @Size(max=120) String label,@Pattern(regexp="TEXT|NUMBER|DATE|BOOLEAN|DROPDOWN") String type,List<String> options,boolean required,int sortOrder){}
}
