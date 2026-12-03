ALTER TABLE ministries
    ADD COLUMN IF NOT EXISTS short_name VARCHAR(80),
    ADD COLUMN IF NOT EXISTS ministry_type VARCHAR(24) NOT NULL DEFAULT 'MINISTRY',
    ADD COLUMN IF NOT EXISTS parent_ministry_id UUID REFERENCES ministries(id),
    ADD COLUMN IF NOT EXISTS icon VARCHAR(80),
    ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
    ADD COLUMN IF NOT EXISTS established_at DATE,
    ADD COLUMN IF NOT EXISTS meeting_day VARCHAR(20),
    ADD COLUMN IF NOT EXISTS meeting_time TIME,
    ADD COLUMN IF NOT EXISTS location VARCHAR(180),
    ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS contact_email VARCHAR(254),
    ADD COLUMN IF NOT EXISTS objectives TEXT,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS membership_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE ministries DROP CONSTRAINT IF EXISTS ministries_status_check;
ALTER TABLE ministries ADD CONSTRAINT ministries_status_check
    CHECK (status IN ('ACTIVE','INACTIVE','ARCHIVED'));

ALTER TABLE ministry_members
    ADD COLUMN IF NOT EXISTS assignment_status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS assigned_by UUID REFERENCES app_users(id),
    ADD COLUMN IF NOT EXISTS left_reason TEXT,
    ADD COLUMN IF NOT EXISTS notes TEXT;

UPDATE ministry_members
SET assignment_status = status
WHERE assignment_status IS NULL OR assignment_status = '';

ALTER TABLE ministry_members DROP CONSTRAINT IF EXISTS ministry_members_status_check;
ALTER TABLE ministry_members ADD CONSTRAINT ministry_members_status_check
    CHECK (status IN ('ACTIVE','INACTIVE','PENDING','SUSPENDED','ENDED'));

ALTER TABLE ministry_members DROP CONSTRAINT IF EXISTS ministry_members_assignment_status_check;
ALTER TABLE ministry_members ADD CONSTRAINT ministry_members_assignment_status_check
    CHECK (assignment_status IN ('ACTIVE','INACTIVE','PENDING','SUSPENDED','ENDED'));

CREATE UNIQUE INDEX IF NOT EXISTS ministry_member_active_unique
    ON ministry_members(ministry_id, member_id)
    WHERE assignment_status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS ministry_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    configurable BOOLEAN NOT NULL DEFAULT TRUE,
    active BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO ministry_roles(name, description) VALUES
    ('Main Leader', 'Oversees the entire ministry'),
    ('Assistant Leader', 'Supports the main leader'),
    ('Secretary', 'Manages records and documentation'),
    ('Treasurer', 'Manages ministry financial records'),
    ('Coordinator', 'Coordinates activities and groups'),
    ('Department Leader', 'Oversees a ministry department'),
    ('Member', 'General ministry member')
ON CONFLICT(name) DO NOTHING;

CREATE TABLE IF NOT EXISTS ministry_leadership (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    role_id UUID NOT NULL REFERENCES ministry_roles(id),
    responsibilities TEXT,
    starts_on DATE NOT NULL DEFAULT CURRENT_DATE,
    ends_on DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE','ENDED','SUSPENDED')),
    appointed_by UUID REFERENCES app_users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE UNIQUE INDEX IF NOT EXISTS ministry_leadership_active_unique
    ON ministry_leadership(ministry_id, member_id, role_id)
    WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS ministry_leadership_member_idx
    ON ministry_leadership(member_id, status);

CREATE TABLE IF NOT EXISTS ministry_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    leader_id UUID REFERENCES members(id),
    meeting_schedule VARCHAR(180),
    location VARCHAR(180),
    capacity INTEGER,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE','INACTIVE','ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(ministry_id, name)
);

CREATE TABLE IF NOT EXISTS ministry_group_members (
    group_id UUID NOT NULL REFERENCES ministry_groups(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    role VARCHAR(100) NOT NULL DEFAULT 'Member',
    joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
    left_at DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE','INACTIVE','ENDED')),
    PRIMARY KEY(group_id, member_id)
);

CREATE TABLE IF NOT EXISTS ministry_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    name VARCHAR(180) NOT NULL,
    description TEXT,
    activity_type VARCHAR(80),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ,
    location VARCHAR(180),
    responsible_leader_id UUID REFERENCES members(id),
    capacity INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'PLANNED'
        CHECK (status IN ('PLANNED','CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED')),
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ministry_attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    activity_id UUID REFERENCES ministry_activities(id) ON DELETE SET NULL,
    title VARCHAR(180) NOT NULL,
    session_at TIMESTAMPTZ NOT NULL,
    location VARCHAR(180),
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN','CLOSED','CANCELLED')),
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ministry_attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES ministry_attendance_sessions(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    attendance_status VARCHAR(16) NOT NULL
        CHECK (attendance_status IN ('PRESENT','ABSENT','EXCUSED','LATE')),
    notes TEXT,
    recorded_by UUID REFERENCES app_users(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(session_id, member_id)
);
CREATE INDEX IF NOT EXISTS ministry_attendance_member_idx
    ON ministry_attendance_records(member_id, attendance_status);

CREATE TABLE IF NOT EXISTS ministry_custom_fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    field_key VARCHAR(80) NOT NULL,
    label VARCHAR(120) NOT NULL,
    field_type VARCHAR(20) NOT NULL
        CHECK (field_type IN ('TEXT','NUMBER','DATE','BOOLEAN','DROPDOWN')),
    options JSONB NOT NULL DEFAULT '[]'::jsonb,
    required BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(ministry_id, field_key)
);

CREATE TABLE IF NOT EXISTS ministry_custom_field_values (
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    field_id UUID NOT NULL REFERENCES ministry_custom_fields(id) ON DELETE CASCADE,
    value JSONB NOT NULL,
    updated_by UUID REFERENCES app_users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(ministry_id, member_id, field_id)
);

CREATE TABLE IF NOT EXISTS ministry_permissions (
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    role VARCHAR(40) NOT NULL,
    permission VARCHAR(80) NOT NULL,
    allowed BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY(ministry_id, role, permission)
);

CREATE TABLE IF NOT EXISTS user_ministry_permissions (
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    ministry_id UUID NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    permission VARCHAR(80) NOT NULL,
    allowed BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY(user_id, ministry_id, permission)
);

CREATE TABLE IF NOT EXISTS ministry_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ministry_id UUID REFERENCES ministries(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES app_users(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO ministries (
    ministry_code, name, short_name, description, ministry_type,
    category, status, established_at, icon
) VALUES
    ('MIN-001','Abadiakoni','Abadiakoni','Deacons Ministry','MINISTRY','Service','ACTIVE','2026-01-01','Shield'),
    ('MIN-002','Abaririmbyi','Abaririmbyi','Choir and Worship Ministry','MINISTRY','Worship','ACTIVE','2026-01-01','Music'),
    ('MIN-003','Umuryango','Umuryango','Family Ministry – Abagabo and Abagore','PARENT','Family','ACTIVE','2026-01-01','Users'),
    ('MIN-004','Abana','Abana','Children''s Ministry','MINISTRY','Children','ACTIVE','2026-01-01','Baby'),
    ('MIN-005','Abagabo','Abagabo','Men''s Ministry','SUBMINISTRY','Family','ACTIVE','2026-01-01','UserRound'),
    ('MIN-006','Abagore','Abagore','Women''s Ministry','SUBMINISTRY','Family','ACTIVE','2026-01-01','UserRound'),
    ('MIN-007','Abakuze','Abakuze','Abasheshe Akanguhe','MINISTRY','Senior Fellowship','ACTIVE','2026-01-01','HeartHandshake')
ON CONFLICT (ministry_code) DO UPDATE SET
    name = EXCLUDED.name,
    short_name = EXCLUDED.short_name,
    description = EXCLUDED.description,
    ministry_type = EXCLUDED.ministry_type,
    category = EXCLUDED.category,
    updated_at = now();

UPDATE ministries AS child
SET parent_ministry_id = parent.id,
    updated_at = now()
FROM ministries AS parent
WHERE parent.name = 'Umuryango'
  AND child.name IN ('Abagabo','Abagore');
