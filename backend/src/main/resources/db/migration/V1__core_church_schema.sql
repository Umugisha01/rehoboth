CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    display_name VARCHAR(160) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ
);
CREATE TABLE roles (
    code VARCHAR(40) PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT
);
INSERT INTO roles (code, name, description) VALUES
    ('SUPER_ADMIN', 'Super Admin', 'Full system administration'),
    ('CHURCH_ADMIN', 'Church Administrator', 'Membership and church administration'),
    ('PASTOR', 'Pastor', 'Membership, spiritual journey and pastoral care'),
    ('MINISTRY_LEADER', 'Ministry Leader', 'Assigned ministry records'),
    ('CELL_LEADER', 'Cell Leader', 'Assigned small group records'),
    ('SUNDAY_SCHOOL_TEACHER', 'Sunday School Teacher', 'Assigned children and class records'),
    ('DATA_ENTRY_CLERK', 'Data Entry Clerk', 'Member registration and permitted edits'),
    ('FINANCE_OFFICER', 'Finance Officer', 'Finance records and reporting');
CREATE TABLE permissions (
    code VARCHAR(80) PRIMARY KEY,
    description VARCHAR(180) NOT NULL
);
INSERT INTO permissions (code, description) VALUES
    ('members:read', 'View member directory and profiles'),
    ('members:write', 'Register and update member records'),
    ('members:export', 'Export member records'),
    ('visitors:manage', 'Manage visitor and follow-up records'),
    ('ministries:manage', 'Manage ministry records and assignments'),
    ('attendance:manage', 'Create sessions and manage attendance'),
    ('children:read', 'View authorized child and guardian records'),
    ('children:write', 'Manage authorized child records and check-in'),
    ('pastoral:read', 'View confidential pastoral care records'),
    ('pastoral:write', 'Manage confidential pastoral care records'),
    ('finance:read', 'View restricted financial records'),
    ('finance:write', 'Manage financial records'),
    ('finance:approve', 'Approve financial transactions'),
    ('administration:manage', 'Manage users, roles and leadership'),
    ('audit:read', 'Review audit history'),
    ('settings:manage', 'Manage church system settings');
CREATE TABLE app_user_roles (
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    role VARCHAR(40) NOT NULL REFERENCES roles(code),
    PRIMARY KEY (user_id, role)
);
CREATE TABLE role_permissions (
    role VARCHAR(40) NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
    permission VARCHAR(80) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
    PRIMARY KEY (role, permission)
);
INSERT INTO role_permissions (role, permission)
SELECT 'SUPER_ADMIN', code FROM permissions;
INSERT INTO role_permissions (role, permission) VALUES
    ('CHURCH_ADMIN', 'members:read'),
    ('CHURCH_ADMIN', 'members:write'),
    ('CHURCH_ADMIN', 'members:export'),
    ('CHURCH_ADMIN', 'visitors:manage'),
    ('CHURCH_ADMIN', 'ministries:manage'),
    ('CHURCH_ADMIN', 'attendance:manage'),
    ('CHURCH_ADMIN', 'administration:manage'),
    ('CHURCH_ADMIN', 'audit:read'),
    ('CHURCH_ADMIN', 'settings:manage'),
    ('PASTOR', 'members:read'),
    ('PASTOR', 'visitors:manage'),
    ('PASTOR', 'attendance:manage'),
    ('PASTOR', 'pastoral:read'),
    ('PASTOR', 'pastoral:write'),
    ('DATA_ENTRY_CLERK', 'members:read'),
    ('DATA_ENTRY_CLERK', 'members:write'),
    ('MINISTRY_LEADER', 'members:read'),
    ('MINISTRY_LEADER', 'ministries:manage'),
    ('MINISTRY_LEADER', 'attendance:manage'),
    ('CELL_LEADER', 'members:read'),
    ('CELL_LEADER', 'attendance:manage'),
    ('SUNDAY_SCHOOL_TEACHER', 'children:read'),
    ('SUNDAY_SCHOOL_TEACHER', 'children:write'),
    ('FINANCE_OFFICER', 'finance:read'),
    ('FINANCE_OFFICER', 'finance:write');

CREATE TABLE members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_number VARCHAR(32) NOT NULL UNIQUE,
    first_name VARCHAR(80) NOT NULL,
    middle_name VARCHAR(80),
    last_name VARCHAR(80) NOT NULL,
    gender VARCHAR(20) NOT NULL DEFAULT 'UNSPECIFIED' CHECK (gender IN ('MALE','FEMALE','OTHER','UNSPECIFIED')),
    birth_date DATE,
    phone VARCHAR(30),
    alternative_phone VARCHAR(30),
    email VARCHAR(254),
    marital_status VARCHAR(24),
    occupation VARCHAR(120),
    education_level VARCHAR(100),
    nationality VARCHAR(80),
    province VARCHAR(100),
    district VARCHAR(100),
    sector VARCHAR(100),
    cell VARCHAR(100),
    village VARCHAR(100),
    street_address VARCHAR(255),
    previous_church VARCHAR(180),
    converted_at DATE,
    baptized BOOLEAN,
    baptism_date DATE,
    baptism_location VARCHAR(180),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','PENDING','TRANSFERRED','DECEASED','SUSPENDED')),
    joined_at DATE,
    pastor_id UUID REFERENCES members(id),
    notes TEXT,
    registered_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at TIMESTAMPTZ
);
CREATE INDEX members_name_idx ON members (lower(last_name), lower(first_name));
CREATE INDEX members_status_idx ON members (status) WHERE archived_at IS NULL;
CREATE INDEX members_phone_idx ON members (phone) WHERE phone IS NOT NULL;
CREATE INDEX members_email_idx ON members (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX members_district_idx ON members (district);
CREATE UNIQUE INDEX members_email_unique_active_idx ON members (lower(email))
    WHERE email IS NOT NULL AND archived_at IS NULL;
CREATE TABLE member_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id),
    previous_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL,
    changed_by UUID REFERENCES app_users(id),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reason TEXT,
    transfer_destination VARCHAR(180),
    transfer_location VARCHAR(180),
    approved_by UUID REFERENCES app_users(id)
);
CREATE INDEX member_status_history_member_idx ON member_status_history(member_id, changed_at DESC);

CREATE TABLE households (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    household_name VARCHAR(160) NOT NULL,
    address TEXT,
    district VARCHAR(100),
    primary_phone VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE household_members (
    household_id UUID NOT NULL REFERENCES households(id),
    member_id UUID NOT NULL REFERENCES members(id),
    relationship VARCHAR(40),
    is_head BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (household_id, member_id)
);
CREATE TABLE member_skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id),
    skill_name VARCHAR(120) NOT NULL,
    willing_to_volunteer BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE(member_id, skill_name)
);

CREATE TABLE ministries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    leader_id UUID REFERENCES members(id),
    assistant_leader_id UUID REFERENCES members(id),
    meeting_schedule VARCHAR(180),
    category VARCHAR(80),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE ministry_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID NOT NULL REFERENCES ministries(id),
    member_id UUID NOT NULL REFERENCES members(id),
    role VARCHAR(100),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
    left_at DATE,
    UNIQUE(ministry_id, member_id, joined_at)
);
CREATE INDEX ministry_members_member_idx ON ministry_members(member_id, status);
CREATE TABLE church_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    group_type VARCHAR(60),
    leader_id UUID REFERENCES members(id),
    assistant_leader_id UUID REFERENCES members(id),
    location VARCHAR(180),
    meeting_day VARCHAR(20),
    meeting_time TIME,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE TABLE group_members (
    group_id UUID NOT NULL REFERENCES church_groups(id),
    member_id UUID NOT NULL REFERENCES members(id),
    role VARCHAR(80),
    joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
    left_at DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    PRIMARY KEY(group_id, member_id)
);

CREATE TABLE visitors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visitor_number VARCHAR(32) NOT NULL UNIQUE,
    first_name VARCHAR(80) NOT NULL,
    last_name VARCHAR(80) NOT NULL,
    gender VARCHAR(20),
    phone VARCHAR(30),
    email VARCHAR(254),
    district VARCHAR(100),
    first_visit_at DATE NOT NULL,
    last_visit_at DATE NOT NULL,
    visit_count INTEGER NOT NULL DEFAULT 1 CHECK (visit_count > 0),
    service_attended VARCHAR(120),
    invited_by_member_id UUID REFERENCES members(id),
    followup_assignee_id UUID REFERENCES members(id),
    followup_due_at TIMESTAMPTZ,
    followup_status VARCHAR(32) NOT NULL DEFAULT 'NEW',
    interested_in_joining BOOLEAN,
    notes TEXT,
    converted_member_id UUID UNIQUE REFERENCES members(id),
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX visitors_followup_idx ON visitors(followup_status, followup_due_at);
CREATE TABLE visitor_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visitor_id UUID NOT NULL REFERENCES visitors(id),
    visited_at DATE NOT NULL,
    service_attended VARCHAR(120),
    invited_by_member_id UUID REFERENCES members(id),
    notes TEXT
);
CREATE TABLE follow_up_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visitor_id UUID REFERENCES visitors(id),
    member_id UUID REFERENCES members(id),
    assigned_to UUID REFERENCES members(id),
    contact_at TIMESTAMPTZ,
    method VARCHAR(40),
    outcome TEXT,
    next_followup_at TIMESTAMPTZ,
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (visitor_id IS NOT NULL OR member_id IS NOT NULL)
);

CREATE TABLE conversion_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id),
    converted_at DATE NOT NULL,
    service_or_event VARCHAR(180),
    prayer_counselor_id UUID REFERENCES members(id),
    followup_leader_id UUID REFERENCES members(id),
    followup_status VARCHAR(32) NOT NULL DEFAULT 'NEW',
    discipleship_started_at DATE,
    discipleship_completed_at DATE,
    baptized BOOLEAN NOT NULL DEFAULT FALSE,
    baptism_date DATE,
    notes TEXT,
    created_by UUID REFERENCES app_users(id)
);
CREATE TABLE discipleship_programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(160) NOT NULL,
    description TEXT,
    instructor_id UUID REFERENCES members(id),
    starts_on DATE,
    ends_on DATE,
    lesson_count INTEGER,
    capacity INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
);
CREATE TABLE discipleship_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES discipleship_programs(id),
    member_id UUID NOT NULL REFERENCES members(id),
    enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(24) NOT NULL DEFAULT 'ENROLLED',
    completed_at DATE,
    UNIQUE(program_id, member_id)
);
CREATE TABLE discipleship_lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES discipleship_programs(id),
    title VARCHAR(180) NOT NULL,
    lesson_date DATE,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE discipleship_lesson_progress (
    lesson_id UUID NOT NULL REFERENCES discipleship_lessons(id),
    enrollment_id UUID NOT NULL REFERENCES discipleship_enrollments(id),
    attended BOOLEAN NOT NULL DEFAULT FALSE,
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    assessment TEXT,
    instructor_notes TEXT,
    PRIMARY KEY(lesson_id, enrollment_id)
);

CREATE TABLE guardians (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(160) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(254),
    address TEXT
);
CREATE TABLE sunday_school_classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    min_age INTEGER,
    max_age INTEGER,
    teacher_id UUID REFERENCES members(id),
    assistant_teacher_id UUID REFERENCES members(id),
    meeting_schedule VARCHAR(180),
    location VARCHAR(120),
    capacity INTEGER,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE TABLE children (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_number VARCHAR(32) NOT NULL UNIQUE,
    first_name VARCHAR(80) NOT NULL,
    last_name VARCHAR(80) NOT NULL,
    birth_date DATE,
    gender VARCHAR(20),
    photo_url TEXT,
    class_id UUID REFERENCES sunday_school_classes(id),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    registered_at DATE NOT NULL DEFAULT CURRENT_DATE,
    restricted_notes TEXT
);
CREATE TABLE child_guardians (
    child_id UUID NOT NULL REFERENCES children(id),
    guardian_id UUID NOT NULL REFERENCES guardians(id),
    relationship VARCHAR(40) NOT NULL,
    primary_contact BOOLEAN NOT NULL DEFAULT FALSE,
    authorized_pickup BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY(child_id, guardian_id)
);
CREATE TABLE child_checkins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_id UUID NOT NULL REFERENCES children(id),
    class_id UUID REFERENCES sunday_school_classes(id),
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    checked_in_by UUID REFERENCES app_users(id),
    checked_out_at TIMESTAMPTZ,
    collected_by_guardian_id UUID REFERENCES guardians(id),
    session_date DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE TABLE youth_profiles (
    member_id UUID PRIMARY KEY REFERENCES members(id),
    group_name VARCHAR(120),
    joined_at DATE,
    school VARCHAR(160),
    education_level VARCHAR(100),
    occupation VARCHAR(120),
    leader_id UUID REFERENCES members(id),
    leadership_position VARCHAR(100),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE service_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_type_id UUID NOT NULL REFERENCES service_types(id),
    title VARCHAR(160),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ,
    location VARCHAR(180),
    recorded_by UUID REFERENCES app_users(id),
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN'
);
CREATE TABLE attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES attendance_sessions(id),
    member_id UUID REFERENCES members(id),
    child_id UUID REFERENCES children(id),
    visitor_id UUID REFERENCES visitors(id),
    attendance_status VARCHAR(16) NOT NULL CHECK (attendance_status IN ('PRESENT','ABSENT','EXCUSED')),
    notes TEXT,
    recorded_by UUID REFERENCES app_users(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(member_id, child_id, visitor_id) = 1)
);
CREATE UNIQUE INDEX attendance_member_session_unique ON attendance_records(session_id, member_id) WHERE member_id IS NOT NULL;
CREATE UNIQUE INDEX attendance_child_session_unique ON attendance_records(session_id, child_id) WHERE child_id IS NOT NULL;
CREATE UNIQUE INDEX attendance_visitor_session_unique ON attendance_records(session_id, visitor_id) WHERE visitor_id IS NOT NULL;
CREATE INDEX attendance_session_idx ON attendance_records(session_id, attendance_status);

CREATE TABLE pastoral_care_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id),
    care_type VARCHAR(40) NOT NULL,
    scheduled_at TIMESTAMPTZ,
    assigned_to UUID REFERENCES members(id),
    priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','FOLLOW_UP_REQUIRED','IN_PROGRESS','COMPLETED')),
    restricted_notes TEXT,
    outcome TEXT,
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pastoral_due_idx ON pastoral_care_records(scheduled_at, status);
CREATE TABLE pastoral_followups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    care_record_id UUID NOT NULL REFERENCES pastoral_care_records(id),
    assigned_to UUID REFERENCES members(id),
    due_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    notes TEXT,
    created_by UUID REFERENCES app_users(id)
);

CREATE TABLE church_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    event_type VARCHAR(60),
    description TEXT,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ,
    location VARCHAR(180),
    organizer_id UUID REFERENCES members(id),
    ministry_id UUID REFERENCES ministries(id),
    capacity INTEGER,
    budget_amount NUMERIC(14,2),
    status VARCHAR(20) NOT NULL DEFAULT 'PLANNED'
);
CREATE TABLE event_participants (
    event_id UUID NOT NULL REFERENCES church_events(id),
    member_id UUID REFERENCES members(id),
    visitor_id UUID REFERENCES visitors(id),
    role VARCHAR(80),
    registration_status VARCHAR(20) NOT NULL DEFAULT 'REGISTERED',
    attended BOOLEAN,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(member_id, visitor_id) = 1),
    UNIQUE(event_id, member_id),
    UNIQUE(event_id, visitor_id)
);
CREATE TABLE leadership_positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    parent_position_id UUID REFERENCES leadership_positions(id)
);
CREATE TABLE leadership_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id),
    position_id UUID NOT NULL REFERENCES leadership_positions(id),
    ministry_id UUID REFERENCES ministries(id),
    starts_on DATE NOT NULL,
    ends_on DATE,
    appointed_by UUID REFERENCES members(id),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    notes TEXT,
    CHECK (ends_on IS NULL OR ends_on >= starts_on)
);

CREATE TABLE finance_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    direction VARCHAR(8) NOT NULL CHECK (direction IN ('INCOME','EXPENSE')),
    active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE income_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES finance_categories(id),
    transaction_date DATE NOT NULL,
    amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    currency CHAR(3) NOT NULL DEFAULT 'RWF',
    payment_method VARCHAR(40),
    received_by UUID REFERENCES app_users(id),
    member_id UUID REFERENCES members(id),
    reference_number VARCHAR(100),
    description TEXT,
    supporting_document_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(160) NOT NULL,
    allocated_amount NUMERIC(14,2) NOT NULL CHECK (allocated_amount >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'RWF',
    ministry_id UUID REFERENCES ministries(id),
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    CHECK (ends_on >= starts_on)
);
CREATE TABLE expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES finance_categories(id),
    budget_id UUID REFERENCES budgets(id),
    description TEXT NOT NULL,
    amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    currency CHAR(3) NOT NULL DEFAULT 'RWF',
    expense_date DATE NOT NULL,
    paid_to VARCHAR(180),
    payment_method VARCHAR(40),
    submitted_by UUID REFERENCES app_users(id),
    approved_by UUID REFERENCES app_users(id),
    approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    receipt_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_users(id),
    title VARCHAR(180) NOT NULL,
    description TEXT,
    target_path VARCHAR(255),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications(user_id, created_at DESC);
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES app_users(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ip_address INET,
    details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_logs_entity_idx ON audit_logs(entity_type, entity_id, occurred_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs(actor_id, occurred_at DESC);
CREATE TABLE church_settings (
    setting_key VARCHAR(120) PRIMARY KEY,
    setting_value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID REFERENCES app_users(id)
);

CREATE TABLE SPRING_SESSION (
    PRIMARY_ID CHAR(36) NOT NULL PRIMARY KEY,
    SESSION_ID CHAR(36) NOT NULL UNIQUE,
    CREATION_TIME BIGINT NOT NULL,
    LAST_ACCESS_TIME BIGINT NOT NULL,
    MAX_INACTIVE_INTERVAL INTEGER NOT NULL,
    EXPIRY_TIME BIGINT NOT NULL,
    PRINCIPAL_NAME VARCHAR(100)
);
CREATE INDEX SPRING_SESSION_IX2 ON SPRING_SESSION (EXPIRY_TIME);
CREATE INDEX SPRING_SESSION_IX3 ON SPRING_SESSION (PRINCIPAL_NAME);
CREATE TABLE SPRING_SESSION_ATTRIBUTES (
    SESSION_PRIMARY_ID CHAR(36) NOT NULL,
    ATTRIBUTE_NAME VARCHAR(200) NOT NULL,
    ATTRIBUTE_BYTES BYTEA NOT NULL,
    PRIMARY KEY (SESSION_PRIMARY_ID, ATTRIBUTE_NAME),
    FOREIGN KEY (SESSION_PRIMARY_ID) REFERENCES SPRING_SESSION(PRIMARY_ID) ON DELETE CASCADE
);
