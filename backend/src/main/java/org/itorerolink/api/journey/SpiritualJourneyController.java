package org.itorerolink.api.journey;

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
import org.springframework.web.bind.annotation.PutMapping;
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
@RequestMapping("/api/spiritual-journey")
public class SpiritualJourneyController {
    private static final Set<String> STAGES = Set.of(
        "FIRST_VISIT", "FAITH_CONVERSATION", "CONVERSION", "DISCIPLESHIP",
        "BAPTISM_PREPARATION", "BAPTIZED", "CHURCH_INTEGRATION", "COMPLETED", "PAUSED"
    );
    private static final Set<String> JOURNEY_STATUSES = Set.of("ACTIVE", "PAUSED", "COMPLETED");
    private static final Set<String> PROGRAM_STATUSES = Set.of("ACTIVE", "INACTIVE", "COMPLETED");
    private static final Set<String> CONVERSION_FOLLOWUP_STATUSES = Set.of(
        "NEW", "CONTACTED", "SCHEDULED", "COMPLETED", "NO_RESPONSE"
    );
    private final JdbcTemplate jdbc;

    public SpiritualJourneyController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/summary")
    JourneySummary summary() {
        return new JourneySummary(
            count("SELECT count(*) FROM spiritual_journey_records"),
            count("SELECT count(*) FROM spiritual_journey_records WHERE status = 'ACTIVE'"),
            count("SELECT count(*) FROM spiritual_journey_records WHERE visitor_id IS NOT NULL AND status = 'ACTIVE'"),
            count("SELECT count(*) FROM spiritual_journey_records WHERE status = 'ACTIVE' AND review_at < now()"),
            count("SELECT count(*) FROM discipleship_programs WHERE status = 'ACTIVE'"),
            count("SELECT count(*) FROM discipleship_enrollments WHERE status IN ('ENROLLED','IN_PROGRESS')")
        );
    }

    @GetMapping("/people")
    List<JourneyPerson> people(
        @RequestParam(defaultValue = "MEMBER") String type,
        @RequestParam String search
    ) {
        String personType = type.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("MEMBER", "VISITOR").contains(personType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Person type must be MEMBER or VISITOR.");
        }
        String term = search.trim();
        if (term.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter at least two characters to search.");
        }
        String pattern = "%" + term + "%";
        String sql = "MEMBER".equals(personType) ? """
            SELECT id, member_number AS person_number,
                   NULLIF(concat_ws(' ', first_name, middle_name, last_name), '') AS person_name
            FROM members
            WHERE status = 'ACTIVE'
              AND (first_name ILIKE ? OR middle_name ILIKE ? OR last_name ILIKE ? OR member_number ILIKE ?)
            ORDER BY first_name, last_name
            LIMIT 25
            """ : """
            SELECT id, visitor_number AS person_number,
                   NULLIF(concat_ws(' ', first_name, last_name), '') AS person_name
            FROM visitors
            WHERE first_name ILIKE ? OR last_name ILIKE ? OR visitor_number ILIKE ? OR phone ILIKE ?
            ORDER BY first_name, last_name
            LIMIT 25
            """;
        return jdbc.query(sql, (rs, row) -> new JourneyPerson(
            rs.getObject("id", UUID.class), rs.getString("person_number"),
            rs.getString("person_name"), personType
        ), pattern, pattern, pattern, pattern);
    }

    @GetMapping("/records")
    JourneyPage records(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String stage,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        validatePage(page, size);
        String stageFilter = normalizeFilter(stage, STAGES, "Journey stage");
        String statusFilter = normalizeFilter(status, JOURNEY_STATUSES, "Journey status");
        String term = "%" + search.trim() + "%";
        String filter = """
            FROM spiritual_journey_records j
            LEFT JOIN members member ON member.id = j.member_id
            LEFT JOIN visitors visitor ON visitor.id = j.visitor_id
            LEFT JOIN members mentor ON mentor.id = j.mentor_id
            WHERE (CAST(? AS varchar) IS NULL OR j.stage = ?)
              AND (CAST(? AS varchar) IS NULL OR j.status = ?)
              AND (? = '%%' OR member.first_name ILIKE ? OR member.last_name ILIKE ?
                   OR member.member_number ILIKE ? OR visitor.first_name ILIKE ?
                   OR visitor.last_name ILIKE ? OR visitor.visitor_number ILIKE ?
                   OR COALESCE(j.next_step, '') ILIKE ?)
            """;
        Long total = jdbc.queryForObject("SELECT count(*) " + filter, Long.class,
            stageFilter, stageFilter, statusFilter, statusFilter,
            term, term, term, term, term, term, term, term);
        List<JourneyRecord> rows = jdbc.query("""
            SELECT j.id, j.member_id, j.visitor_id,
                   COALESCE(NULLIF(concat_ws(' ', member.first_name, member.middle_name, member.last_name), ''),
                            NULLIF(concat_ws(' ', visitor.first_name, visitor.last_name), '')) AS person_name,
                   COALESCE(member.member_number, visitor.visitor_number) AS person_number,
                   mentor.id AS mentor_id,
                   NULLIF(concat_ws(' ', mentor.first_name, mentor.last_name), '') AS mentor_name,
                   j.stage, j.status, j.next_step, j.review_at, j.started_at, j.updated_at,
                   (SELECT count(*) FROM discipleship_enrollments e WHERE e.member_id = j.member_id) AS program_count
            """ + filter + """
            ORDER BY CASE WHEN j.status = 'ACTIVE' AND j.review_at < now() THEN 0 ELSE 1 END,
                     j.review_at NULLS LAST, j.updated_at DESC
            LIMIT ? OFFSET ?
            """, (rs, row) -> new JourneyRecord(
            rs.getObject("id", UUID.class), rs.getObject("member_id", UUID.class),
            rs.getObject("visitor_id", UUID.class), rs.getString("person_name"),
            rs.getString("person_number"), rs.getObject("mentor_id", UUID.class),
            rs.getString("mentor_name"), rs.getString("stage"), rs.getString("status"),
            rs.getString("next_step"),
            rs.getTimestamp("review_at") == null ? null : rs.getTimestamp("review_at").toInstant().toString(),
            rs.getTimestamp("started_at").toInstant().toString(),
            rs.getTimestamp("updated_at").toInstant().toString(), rs.getInt("program_count")
        ), stageFilter, stageFilter, statusFilter, statusFilter,
            term, term, term, term, term, term, term, term,
            size, (long) page * size);
        long count = total == null ? 0 : total;
        return new JourneyPage(rows, count, (int) Math.ceil((double) count / size), page, size);
    }

    @PostMapping("/records")
    @Transactional
    JourneyRecord createJourney(@Valid @RequestBody JourneyInput input, Authentication authentication) {
        if ((input.memberId() == null) == (input.visitorId() == null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose exactly one member or visitor for this journey.");
        }
        if (input.memberId() != null) requireMember(input.memberId());
        if (input.visitorId() != null) requireVisitor(input.visitorId());
        if (input.mentorId() != null) requireMember(input.mentorId());
        String stage = normalizeValue(input.stage(), STAGES, "Journey stage");
        String status = normalizeValue(input.status(), JOURNEY_STATUSES, "Journey status");
        if ("ACTIVE".equals(status)) {
            String duplicateSql = input.memberId() != null
                ? "SELECT count(*) FROM spiritual_journey_records WHERE member_id = ? AND status = 'ACTIVE'"
                : "SELECT count(*) FROM spiritual_journey_records WHERE visitor_id = ? AND status = 'ACTIVE'";
            UUID personId = input.memberId() != null ? input.memberId() : input.visitorId();
            Integer existing = jdbc.queryForObject(duplicateSql, Integer.class, personId);
            if (existing != null && existing > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This person already has an active spiritual journey.");
            }
        }
        if ("COMPLETED".equals(stage) && !"COMPLETED".equals(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A completed journey stage requires completed status.");
        }
        UUID actor = actorId(authentication);
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO spiritual_journey_records
                (id, member_id, visitor_id, stage, status, mentor_id, next_step, review_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, input.memberId(), input.visitorId(), stage, status, input.mentorId(),
            clean(input.nextStep()), input.reviewAt(), actor);
        jdbc.update("""
            INSERT INTO spiritual_journey_stage_history
                (journey_id, previous_stage, new_stage, changed_by, notes)
            VALUES (?, NULL, ?, ?, ?)
            """, id, stage, actor, clean(input.notes()));
        audit(actor, "SPIRITUAL_JOURNEY_CREATED", id, "Started journey at " + stage);
        return findJourney(id);
    }

    @GetMapping("/records/{id}")
    JourneyDetail journeyDetail(@PathVariable UUID id) {
        JourneyRecord journey = findJourney(id);
        List<StageHistory> history = jdbc.query("""
            SELECT h.id, h.previous_stage, h.new_stage, h.changed_at, h.notes,
                   NULLIF(concat_ws(' ', u.display_name), '') AS changed_by_name
            FROM spiritual_journey_stage_history h
            LEFT JOIN app_users u ON u.id = h.changed_by
            WHERE h.journey_id = ?
            ORDER BY h.changed_at DESC
            """, (rs, row) -> new StageHistory(
            rs.getObject("id", UUID.class), rs.getString("previous_stage"), rs.getString("new_stage"),
            rs.getTimestamp("changed_at").toInstant().toString(), rs.getString("changed_by_name"),
            rs.getString("notes")
        ), id);
        List<JourneyMilestone> milestones = jdbc.query("""
            SELECT m.id, m.title, m.description, m.completed_at, m.mentor_id,
                   NULLIF(concat_ws(' ', mentor.first_name, mentor.last_name), '') AS mentor_name
            FROM spiritual_journey_milestones m
            LEFT JOIN members mentor ON mentor.id = m.mentor_id
            WHERE m.journey_id = ?
            ORDER BY m.completed_at DESC
            """, (rs, row) -> new JourneyMilestone(
            rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("description"),
            rs.getTimestamp("completed_at").toInstant().toString(),
            rs.getObject("mentor_id", UUID.class), rs.getString("mentor_name")
        ), id);
        List<JourneyEnrollmentBase> enrollmentRows = jdbc.query("""
            SELECT e.id, e.program_id, p.name AS program_name, e.enrolled_at,
                   e.completed_at, e.status
            FROM discipleship_enrollments e
            JOIN discipleship_programs p ON p.id = e.program_id
            WHERE e.member_id = ?
            ORDER BY e.enrolled_at DESC, p.name
            """, (rs, row) -> new JourneyEnrollmentBase(
            rs.getObject("id", UUID.class), rs.getObject("program_id", UUID.class),
            rs.getString("program_name"), rs.getObject("enrolled_at", LocalDate.class),
            rs.getObject("completed_at", LocalDate.class), rs.getString("status")
        ), journey.memberId() == null ? new UUID(0, 0) : journey.memberId());
        List<JourneyEnrollment> enrollments = enrollmentRows.stream()
            .map(row -> new JourneyEnrollment(row.id(), row.programId(), row.programName(),
                row.enrolledAt(), row.completedAt(), row.status(), loadLessons(row.id())))
            .toList();
        ConversionRecord conversion = journey.memberId() == null ? null : findConversion(journey.memberId());
        return new JourneyDetail(journey, history, milestones, enrollments, conversion);
    }

    @PatchMapping("/records/{id}")
    @Transactional
    JourneyRecord updateJourney(
        @PathVariable UUID id,
        @Valid @RequestBody JourneyUpdateInput input,
        Authentication authentication
    ) {
        JourneyRecord current = findJourney(id);
        if (input.mentorId() != null) requireMember(input.mentorId());
        String stage = normalizeValue(input.stage(), STAGES, "Journey stage");
        String status = normalizeValue(input.status(), JOURNEY_STATUSES, "Journey status");
        if ("COMPLETED".equals(stage) && !"COMPLETED".equals(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A completed journey stage requires completed status.");
        }
        if (!"COMPLETED".equals(stage) && "COMPLETED".equals(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Set the journey stage to completed before closing it.");
        }
        UUID actor = actorId(authentication);
        jdbc.update("""
            UPDATE spiritual_journey_records
            SET stage = ?, status = ?, mentor_id = ?, next_step = ?, review_at = ?, updated_at = now()
            WHERE id = ?
            """, stage, status, input.mentorId(), clean(input.nextStep()), input.reviewAt(), id);
        if (!current.stage().equals(stage)) {
            jdbc.update("""
                INSERT INTO spiritual_journey_stage_history
                    (journey_id, previous_stage, new_stage, changed_by, notes)
                VALUES (?, ?, ?, ?, ?)
                """, id, current.stage(), stage, actor, clean(input.stageNotes()));
        }
        audit(actor, "SPIRITUAL_JOURNEY_UPDATED", id,
            "Changed stage/status to " + stage + "/" + status);
        return findJourney(id);
    }

    @PostMapping("/records/{id}/milestones")
    @Transactional
    JourneyMilestone addMilestone(
        @PathVariable UUID id,
        @Valid @RequestBody MilestoneInput input,
        Authentication authentication
    ) {
        findJourney(id);
        if (input.mentorId() != null) requireMember(input.mentorId());
        UUID milestoneId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO spiritual_journey_milestones (id, journey_id, title, description, mentor_id, recorded_by)
            VALUES (?, ?, ?, ?, ?, ?)
            """, milestoneId, id, input.title().trim(), clean(input.description()),
            input.mentorId(), actorId(authentication));
        audit(actorId(authentication), "SPIRITUAL_JOURNEY_MILESTONE_RECORDED", id,
            "Recorded milestone " + input.title());
        return jdbc.queryForObject("""
            SELECT m.id, m.title, m.description, m.completed_at, m.mentor_id,
                   NULLIF(concat_ws(' ', mentor.first_name, mentor.last_name), '') AS mentor_name
            FROM spiritual_journey_milestones m
            LEFT JOIN members mentor ON mentor.id = m.mentor_id
            WHERE m.id = ?
            """, (rs, row) -> new JourneyMilestone(
            rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("description"),
            rs.getTimestamp("completed_at").toInstant().toString(),
            rs.getObject("mentor_id", UUID.class), rs.getString("mentor_name")
        ), milestoneId);
    }

    @GetMapping("/programs")
    List<DiscipleshipProgram> programs() {
        return jdbc.query("""
            SELECT p.id, p.name, p.description, p.instructor_id,
                   NULLIF(concat_ws(' ', instructor.first_name, instructor.last_name), '') AS instructor_name,
                   p.starts_on, p.ends_on, p.lesson_count, p.capacity, p.status,
                   (SELECT count(*) FROM discipleship_enrollments e WHERE e.program_id = p.id) AS enrollment_count
            FROM discipleship_programs p
            LEFT JOIN members instructor ON instructor.id = p.instructor_id
            ORDER BY CASE WHEN p.status = 'ACTIVE' THEN 0 ELSE 1 END, p.name
            """, (rs, row) -> new DiscipleshipProgram(
            rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("description"),
            rs.getObject("instructor_id", UUID.class), rs.getString("instructor_name"),
            rs.getObject("starts_on", LocalDate.class), rs.getObject("ends_on", LocalDate.class),
            rs.getInt("lesson_count"), rs.getObject("capacity", Integer.class),
            rs.getString("status"), rs.getInt("enrollment_count")
        ));
    }

    @PostMapping("/programs")
    @Transactional
    DiscipleshipProgram createProgram(
        @Valid @RequestBody ProgramInput input,
        Authentication authentication
    ) {
        if (input.instructorId() != null) requireMember(input.instructorId());
        validateProgramDates(input.startsOn(), input.endsOn());
        validateProgramCapacity(input.capacity());
        String status = normalizeValue(input.status(), PROGRAM_STATUSES, "Program status");
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO discipleship_programs
                (id, name, description, instructor_id, starts_on, ends_on, capacity, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, id, input.name().trim(), clean(input.description()), input.instructorId(),
            input.startsOn(), input.endsOn(), input.capacity(), status);
        audit(actorId(authentication), "DISCIPLESHIP_PROGRAM_CREATED", id, "Created program " + input.name());
        return findProgram(id);
    }

    @PatchMapping("/programs/{id}")
    @Transactional
    DiscipleshipProgram updateProgram(
        @PathVariable UUID id,
        @Valid @RequestBody ProgramInput input,
        Authentication authentication
    ) {
        findProgram(id);
        if (input.instructorId() != null) requireMember(input.instructorId());
        validateProgramDates(input.startsOn(), input.endsOn());
        validateProgramCapacity(input.capacity());
        String status = normalizeValue(input.status(), PROGRAM_STATUSES, "Program status");
        jdbc.update("""
            UPDATE discipleship_programs
            SET name = ?, description = ?, instructor_id = ?, starts_on = ?, ends_on = ?,
                capacity = ?, status = ?
            WHERE id = ?
            """, input.name().trim(), clean(input.description()), input.instructorId(),
            input.startsOn(), input.endsOn(), input.capacity(), status, id);
        audit(actorId(authentication), "DISCIPLESHIP_PROGRAM_UPDATED", id, "Updated program " + input.name());
        return findProgram(id);
    }

    @PostMapping("/programs/{id}/lessons")
    @Transactional
    DiscipleshipLesson addLesson(
        @PathVariable UUID id,
        @Valid @RequestBody LessonInput input,
        Authentication authentication
    ) {
        findProgram(id);
        Integer nextSort = jdbc.queryForObject(
            "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM discipleship_lessons WHERE program_id = ?",
            Integer.class, id);
        UUID lessonId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO discipleship_lessons (id, program_id, title, lesson_date, sort_order)
            VALUES (?, ?, ?, ?, ?)
            """, lessonId, id, input.title().trim(), input.lessonDate(), nextSort);
        jdbc.update("""
            UPDATE discipleship_programs
            SET lesson_count = (SELECT count(*) FROM discipleship_lessons WHERE program_id = ?)
            WHERE id = ?
            """, id, id);
        audit(actorId(authentication), "DISCIPLESHIP_LESSON_CREATED", lessonId, "Added lesson to program " + id);
        return new DiscipleshipLesson(lessonId, id, input.title().trim(), input.lessonDate(), nextSort, false, false, null, null);
    }

    @PostMapping("/records/{id}/enrollments")
    @Transactional
    JourneyEnrollment enroll(
        @PathVariable UUID id,
        @Valid @RequestBody EnrollmentInput input,
        Authentication authentication
    ) {
        JourneyRecord journey = findJourney(id);
        if (journey.memberId() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Link the visitor to a central member profile before enrolling in a discipleship program.");
        }
        DiscipleshipProgram program = findProgram(input.programId());
        if (!"ACTIVE".equals(program.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only active programs accept enrollments.");
        }
        if (program.capacity() != null && program.enrollmentCount() >= program.capacity()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The discipleship program has reached capacity.");
        }
        Integer alreadyEnrolled = jdbc.queryForObject("""
            SELECT count(*) FROM discipleship_enrollments WHERE program_id = ? AND member_id = ?
            """, Integer.class, input.programId(), journey.memberId());
        if (alreadyEnrolled != null && alreadyEnrolled > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This member is already enrolled in the program.");
        }
        UUID enrollmentId = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO discipleship_enrollments (id, program_id, member_id, enrolled_at, status)
            VALUES (?, ?, ?, COALESCE(?, CURRENT_DATE), 'ENROLLED')
            """, enrollmentId, input.programId(), journey.memberId(), input.enrolledAt());
        audit(actorId(authentication), "DISCIPLESHIP_ENROLLMENT_CREATED", enrollmentId,
            "Enrolled member in " + program.name());
        return findEnrollment(enrollmentId);
    }

    @PutMapping("/enrollments/{enrollmentId}/lessons/{lessonId}")
    @Transactional
    DiscipleshipLesson updateLessonProgress(
        @PathVariable UUID enrollmentId,
        @PathVariable UUID lessonId,
        @Valid @RequestBody LessonProgressInput input,
        Authentication authentication
    ) {
        Integer matchCount = jdbc.queryForObject("""
            SELECT count(*)
            FROM discipleship_enrollments e
            JOIN discipleship_lessons l ON l.program_id = e.program_id
            WHERE e.id = ? AND l.id = ?
            """, Integer.class, enrollmentId, lessonId);
        if (matchCount == null || matchCount == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lesson was not found in this enrollment's program.");
        }
        jdbc.update("""
            INSERT INTO discipleship_lesson_progress
                (lesson_id, enrollment_id, attended, completed, assessment, instructor_notes)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (lesson_id, enrollment_id) DO UPDATE SET
                attended = EXCLUDED.attended,
                completed = EXCLUDED.completed,
                assessment = EXCLUDED.assessment,
                instructor_notes = EXCLUDED.instructor_notes
            """, lessonId, enrollmentId, input.attended(), input.completed(),
            clean(input.assessment()), clean(input.instructorNotes()));
        jdbc.update("""
            UPDATE discipleship_enrollments e
            SET status = CASE
                    WHEN (SELECT count(*) FROM discipleship_lessons l WHERE l.program_id = e.program_id) > 0
                     AND (SELECT count(*) FROM discipleship_lesson_progress p
                          JOIN discipleship_lessons l ON l.id = p.lesson_id
                          WHERE p.enrollment_id = e.id AND p.completed = TRUE) =
                         (SELECT count(*) FROM discipleship_lessons l WHERE l.program_id = e.program_id)
                    THEN 'COMPLETED'
                    WHEN EXISTS (SELECT 1 FROM discipleship_lesson_progress p
                                 WHERE p.enrollment_id = e.id AND (p.attended = TRUE OR p.completed = TRUE))
                    THEN 'IN_PROGRESS'
                    ELSE 'ENROLLED'
                END,
                completed_at = CASE
                    WHEN (SELECT count(*) FROM discipleship_lessons l WHERE l.program_id = e.program_id) > 0
                     AND (SELECT count(*) FROM discipleship_lesson_progress p
                          JOIN discipleship_lessons l ON l.id = p.lesson_id
                          WHERE p.enrollment_id = e.id AND p.completed = TRUE) =
                         (SELECT count(*) FROM discipleship_lessons l WHERE l.program_id = e.program_id)
                    THEN COALESCE(e.completed_at, CURRENT_DATE)
                    ELSE NULL
                END
            WHERE e.id = ?
            """, enrollmentId);
        audit(actorId(authentication), "DISCIPLESHIP_PROGRESS_UPDATED", enrollmentId,
            "Updated lesson progress for lesson " + lessonId);
        return findLesson(lessonId, enrollmentId);
    }

    @PostMapping("/records/{id}/conversion")
    @Transactional
    ConversionRecord saveConversion(
        @PathVariable UUID id,
        @Valid @RequestBody ConversionInput input,
        Authentication authentication
    ) {
        JourneyRecord journey = findJourney(id);
        if (journey.memberId() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "A conversion and baptism record requires a central member profile.");
        }
        if (input.baptized() && input.baptismDate() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide the baptism date when marking baptized.");
        }
        if (input.prayerCounselorId() != null) requireMember(input.prayerCounselorId());
        if (input.followupLeaderId() != null) requireMember(input.followupLeaderId());
        String followupStatus = normalizeValue(
            input.followupStatus() == null || input.followupStatus().isBlank() ? "NEW" : input.followupStatus(),
            CONVERSION_FOLLOWUP_STATUSES, "Conversion follow-up status");
        UUID actor = actorId(authentication);
        List<UUID> existingIds = jdbc.query(
            "SELECT id FROM conversion_records WHERE member_id = ? ORDER BY converted_at DESC LIMIT 1",
            (rs, row) -> rs.getObject("id", UUID.class), journey.memberId());
        UUID conversionId;
        if (existingIds.isEmpty()) {
            conversionId = UUID.randomUUID();
            jdbc.update("""
                INSERT INTO conversion_records
                    (id, member_id, converted_at, service_or_event, prayer_counselor_id, followup_leader_id,
                     followup_status, discipleship_started_at, discipleship_completed_at, baptized,
                     baptism_date, notes, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, conversionId, journey.memberId(), input.convertedAt(), clean(input.serviceOrEvent()),
                input.prayerCounselorId(), input.followupLeaderId(), followupStatus,
                input.discipleshipStartedAt(), input.discipleshipCompletedAt(), input.baptized(),
                input.baptismDate(), clean(input.notes()), actor);
        } else {
            conversionId = existingIds.get(0);
            jdbc.update("""
                UPDATE conversion_records
                SET converted_at = ?, service_or_event = ?, prayer_counselor_id = ?,
                    followup_leader_id = ?, followup_status = ?, discipleship_started_at = ?,
                    discipleship_completed_at = ?, baptized = ?, baptism_date = ?, notes = ?
                WHERE id = ?
                """, input.convertedAt(), clean(input.serviceOrEvent()), input.prayerCounselorId(),
                input.followupLeaderId(), followupStatus, input.discipleshipStartedAt(),
                input.discipleshipCompletedAt(), input.baptized(), input.baptismDate(),
                clean(input.notes()), conversionId);
        }
        jdbc.update("""
            UPDATE members SET converted_at = ?, baptized = ?, baptism_date = ?, updated_at = now()
            WHERE id = ?
            """, input.convertedAt(), input.baptized(), input.baptismDate(), journey.memberId());
        audit(actor, "CONVERSION_RECORD_UPDATED", conversionId, "Updated conversion and baptism record");
        return findConversion(journey.memberId());
    }

    private JourneyRecord findJourney(UUID id) {
        List<JourneyRecord> rows = jdbc.query("""
            SELECT j.id, j.member_id, j.visitor_id,
                   COALESCE(NULLIF(concat_ws(' ', member.first_name, member.middle_name, member.last_name), ''),
                            NULLIF(concat_ws(' ', visitor.first_name, visitor.last_name), '')) AS person_name,
                   COALESCE(member.member_number, visitor.visitor_number) AS person_number,
                   mentor.id AS mentor_id, NULLIF(concat_ws(' ', mentor.first_name, mentor.last_name), '') AS mentor_name,
                   j.stage, j.status, j.next_step, j.review_at, j.started_at, j.updated_at,
                   (SELECT count(*) FROM discipleship_enrollments e WHERE e.member_id = j.member_id) AS program_count
            FROM spiritual_journey_records j
            LEFT JOIN members member ON member.id = j.member_id
            LEFT JOIN visitors visitor ON visitor.id = j.visitor_id
            LEFT JOIN members mentor ON mentor.id = j.mentor_id
            WHERE j.id = ?
            """, (rs, row) -> new JourneyRecord(
            rs.getObject("id", UUID.class), rs.getObject("member_id", UUID.class),
            rs.getObject("visitor_id", UUID.class), rs.getString("person_name"), rs.getString("person_number"),
            rs.getObject("mentor_id", UUID.class), rs.getString("mentor_name"),
            rs.getString("stage"), rs.getString("status"), rs.getString("next_step"),
            rs.getTimestamp("review_at") == null ? null : rs.getTimestamp("review_at").toInstant().toString(),
            rs.getTimestamp("started_at").toInstant().toString(),
            rs.getTimestamp("updated_at").toInstant().toString(), rs.getInt("program_count")
        ), id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Spiritual journey was not found.");
        return rows.get(0);
    }

    private DiscipleshipProgram findProgram(UUID id) {
        List<DiscipleshipProgram> rows = jdbc.query("""
            SELECT p.id, p.name, p.description, p.instructor_id,
                   NULLIF(concat_ws(' ', instructor.first_name, instructor.last_name), '') AS instructor_name,
                   p.starts_on, p.ends_on, p.lesson_count, p.capacity, p.status,
                   (SELECT count(*) FROM discipleship_enrollments e WHERE e.program_id = p.id) AS enrollment_count
            FROM discipleship_programs p LEFT JOIN members instructor ON instructor.id = p.instructor_id
            WHERE p.id = ?
            """, (rs, row) -> new DiscipleshipProgram(
            rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("description"),
            rs.getObject("instructor_id", UUID.class), rs.getString("instructor_name"),
            rs.getObject("starts_on", LocalDate.class), rs.getObject("ends_on", LocalDate.class),
            rs.getInt("lesson_count"), rs.getObject("capacity", Integer.class),
            rs.getString("status"), rs.getInt("enrollment_count")
        ), id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Discipleship program was not found.");
        return rows.get(0);
    }

    private JourneyEnrollment findEnrollment(UUID id) {
        List<JourneyEnrollmentBase> rows = jdbc.query("""
            SELECT e.id, e.program_id, p.name AS program_name, e.enrolled_at, e.completed_at, e.status
            FROM discipleship_enrollments e JOIN discipleship_programs p ON p.id = e.program_id
            WHERE e.id = ?
            """, (rs, row) -> new JourneyEnrollmentBase(
            rs.getObject("id", UUID.class), rs.getObject("program_id", UUID.class), rs.getString("program_name"),
            rs.getObject("enrolled_at", LocalDate.class), rs.getObject("completed_at", LocalDate.class),
            rs.getString("status")
        ), id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Discipleship enrollment was not found.");
        JourneyEnrollmentBase row = rows.get(0);
        return new JourneyEnrollment(row.id(), row.programId(), row.programName(),
            row.enrolledAt(), row.completedAt(), row.status(), loadLessons(row.id()));
    }

    private List<DiscipleshipLesson> loadLessons(UUID enrollmentId) {
        return jdbc.query("""
            SELECT l.id, l.program_id, l.title, l.lesson_date, l.sort_order,
                   COALESCE(p.attended, FALSE) AS attended, COALESCE(p.completed, FALSE) AS completed,
                   p.assessment, p.instructor_notes
            FROM discipleship_enrollments e
            JOIN discipleship_lessons l ON l.program_id = e.program_id
            LEFT JOIN discipleship_lesson_progress p ON p.lesson_id = l.id AND p.enrollment_id = e.id
            WHERE e.id = ?
            ORDER BY l.sort_order, l.lesson_date NULLS LAST, l.title
            """, (rs, row) -> new DiscipleshipLesson(
            rs.getObject("id", UUID.class), rs.getObject("program_id", UUID.class),
            rs.getString("title"), rs.getObject("lesson_date", LocalDate.class),
            rs.getInt("sort_order"), rs.getBoolean("attended"), rs.getBoolean("completed"),
            rs.getString("assessment"), rs.getString("instructor_notes")
        ), enrollmentId);
    }

    private DiscipleshipLesson findLesson(UUID lessonId, UUID enrollmentId) {
        List<DiscipleshipLesson> rows = jdbc.query("""
            SELECT l.id, l.program_id, l.title, l.lesson_date, l.sort_order,
                   p.attended, p.completed, p.assessment, p.instructor_notes
            FROM discipleship_lessons l
            JOIN discipleship_lesson_progress p ON p.lesson_id = l.id
            WHERE l.id = ? AND p.enrollment_id = ?
            """, (rs, row) -> new DiscipleshipLesson(
            rs.getObject("id", UUID.class), rs.getObject("program_id", UUID.class),
            rs.getString("title"), rs.getObject("lesson_date", LocalDate.class), rs.getInt("sort_order"),
            rs.getBoolean("attended"), rs.getBoolean("completed"),
            rs.getString("assessment"), rs.getString("instructor_notes")
        ), lessonId, enrollmentId);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lesson progress was not found.");
        return rows.get(0);
    }

    private ConversionRecord findConversion(UUID memberId) {
        List<ConversionRecord> rows = jdbc.query("""
            SELECT id, member_id, converted_at, service_or_event, prayer_counselor_id,
                   followup_leader_id, followup_status, discipleship_started_at,
                   discipleship_completed_at, baptized, baptism_date, notes
            FROM conversion_records
            WHERE member_id = ?
            ORDER BY converted_at DESC
            LIMIT 1
            """, (rs, row) -> new ConversionRecord(
            rs.getObject("id", UUID.class), rs.getObject("member_id", UUID.class),
            rs.getObject("converted_at", LocalDate.class), rs.getString("service_or_event"),
            rs.getObject("prayer_counselor_id", UUID.class), rs.getObject("followup_leader_id", UUID.class),
            rs.getString("followup_status"), rs.getObject("discipleship_started_at", LocalDate.class),
            rs.getObject("discipleship_completed_at", LocalDate.class), rs.getBoolean("baptized"),
            rs.getObject("baptism_date", LocalDate.class), rs.getString("notes")
        ), memberId);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private void requireMember(UUID id) {
        Integer count = jdbc.queryForObject(
            "SELECT count(*) FROM members WHERE id = ? AND archived_at IS NULL", Integer.class, id);
        if (count == null || count == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Member was not found.");
    }

    private void requireVisitor(UUID id) {
        Integer count = jdbc.queryForObject("SELECT count(*) FROM visitors WHERE id = ?", Integer.class, id);
        if (count == null || count == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Visitor was not found.");
    }

    private UUID actorId(Authentication authentication) {
        return jdbc.query("SELECT id FROM app_users WHERE lower(email) = lower(?)",
            rs -> rs.next() ? rs.getObject(1, UUID.class) : null, authentication.getName());
    }

    private void audit(UUID actor, String action, UUID entityId, String summary) {
        jdbc.update("""
            INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
            VALUES (?, ?, 'SPIRITUAL_JOURNEY', ?, jsonb_build_object('summary', ?))
            """, actor, action, entityId, summary);
    }

    private String normalizeFilter(String value, Set<String> allowed, String label) {
        if (value == null || value.isBlank()) return null;
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(normalized)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is not valid.");
        return normalized;
    }

    private String normalizeValue(String value, Set<String> allowed, String label) {
        if (value == null || value.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is required.");
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(normalized)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is not valid.");
        return normalized;
    }

    private void validateProgramDates(LocalDate startsOn, LocalDate endsOn) {
        if (startsOn != null && endsOn != null && endsOn.isBefore(startsOn)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Program end date must be on or after its start date.");
        }
    }

    private void validateProgramCapacity(Integer capacity) {
        if (capacity != null && capacity < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Program capacity must be a positive number.");
        }
    }

    private long count(String sql) {
        Long value = jdbc.queryForObject(sql, Long.class);
        return value == null ? 0 : value;
    }

    private static void validatePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page must be non-negative and size must be between 1 and 100.");
        }
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    public record JourneyPerson(UUID id, String number, String name, String type) {}
    public record JourneySummary(
        long total, long active, long visitors, long overdueReviews, long activePrograms, long ongoingEnrollments
    ) {}
    public record JourneyPage(List<JourneyRecord> content, long totalElements, int totalPages, int number, int size) {}
    public record JourneyRecord(
        UUID id, UUID memberId, UUID visitorId, String personName, String personNumber,
        UUID mentorId, String mentorName, String stage, String status, String nextStep,
        String reviewAt, String startedAt, String updatedAt, int programCount
    ) {}
    public record JourneyDetail(
        JourneyRecord journey, List<StageHistory> history, List<JourneyMilestone> milestones,
        List<JourneyEnrollment> enrollments, ConversionRecord conversion
    ) {}
    public record StageHistory(UUID id, String previousStage, String newStage, String changedAt, String changedByName, String notes) {}
    public record JourneyMilestone(UUID id, String title, String description, String completedAt, UUID mentorId, String mentorName) {}
    public record JourneyEnrollment(
        UUID id, UUID programId, String programName, LocalDate enrolledAt, LocalDate completedAt,
        String status, List<DiscipleshipLesson> lessons
    ) {}
    public record DiscipleshipLesson(
        UUID id, UUID programId, String title, LocalDate lessonDate, int sortOrder,
        boolean attended, boolean completed, String assessment, String instructorNotes
    ) {}
    public record DiscipleshipProgram(
        UUID id, String name, String description, UUID instructorId, String instructorName,
        LocalDate startsOn, LocalDate endsOn, Integer lessonCount, Integer capacity,
        String status, int enrollmentCount
    ) {}
    public record ConversionRecord(
        UUID id, UUID memberId, LocalDate convertedAt, String serviceOrEvent,
        UUID prayerCounselorId, UUID followupLeaderId, String followupStatus,
        LocalDate discipleshipStartedAt, LocalDate discipleshipCompletedAt,
        boolean baptized, LocalDate baptismDate, String notes
    ) {}
    public record JourneyInput(
        UUID memberId, UUID visitorId, @NotBlank String stage, @NotBlank String status,
        UUID mentorId, @Size(max = 5000) String nextStep, OffsetDateTime reviewAt,
        @Size(max = 5000) String notes
    ) {}
    public record JourneyUpdateInput(
        @NotBlank String stage, @NotBlank String status, UUID mentorId,
        @Size(max = 5000) String nextStep, OffsetDateTime reviewAt,
        @Size(max = 5000) String stageNotes
    ) {}
    public record MilestoneInput(
        @NotBlank @Size(max = 180) String title, @Size(max = 5000) String description, UUID mentorId
    ) {}
    public record ProgramInput(
        @NotBlank @Size(max = 160) String name, @Size(max = 5000) String description,
        UUID instructorId, LocalDate startsOn, LocalDate endsOn, Integer capacity, @NotBlank String status
    ) {}
    public record LessonInput(@NotBlank @Size(max = 180) String title, LocalDate lessonDate) {}
    public record EnrollmentInput(@NotNull UUID programId, LocalDate enrolledAt) {}
    public record LessonProgressInput(
        boolean attended, boolean completed, @Size(max = 5000) String assessment,
        @Size(max = 5000) String instructorNotes
    ) {}
    public record ConversionInput(
        @NotNull LocalDate convertedAt, @Size(max = 180) String serviceOrEvent,
        UUID prayerCounselorId, UUID followupLeaderId, String followupStatus,
        LocalDate discipleshipStartedAt, LocalDate discipleshipCompletedAt,
        boolean baptized, LocalDate baptismDate, @Size(max = 5000) String notes
    ) {}
    private record JourneyEnrollmentBase(
        UUID id, UUID programId, String programName, LocalDate enrolledAt, LocalDate completedAt, String status
    ) {}
}
