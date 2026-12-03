ALTER TABLE sunday_school_classes
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS color VARCHAR(20),
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE children
    ADD COLUMN IF NOT EXISTS middle_name VARCHAR(80),
    ADD COLUMN IF NOT EXISTS medical_notes TEXT,
    ADD COLUMN IF NOT EXISTS allergies TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact VARCHAR(160),
    ADD COLUMN IF NOT EXISTS emergency_phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS consent_photo BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS consent_data BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE children DROP CONSTRAINT IF EXISTS children_gender_check;
ALTER TABLE children ADD CONSTRAINT children_gender_check
    CHECK (gender IS NULL OR gender IN ('MALE','FEMALE','OTHER','UNSPECIFIED'));

CREATE TABLE IF NOT EXISTS youth_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    age_min INTEGER,
    age_max INTEGER,
    leader_id UUID REFERENCES members(id),
    meeting_schedule VARCHAR(180),
    location VARCHAR(180),
    capacity INTEGER,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at TIMESTAMPTZ
);

ALTER TABLE youth_profiles
    ADD COLUMN IF NOT EXISTS id UUID,
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES youth_groups(id),
    ADD COLUMN IF NOT EXISTS first_name VARCHAR(80),
    ADD COLUMN IF NOT EXISTS last_name VARCHAR(80),
    ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
    ADD COLUMN IF NOT EXISTS birth_date DATE,
    ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS email VARCHAR(254),
    ADD COLUMN IF NOT EXISTS district VARCHAR(100),
    ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE youth_profiles DROP CONSTRAINT IF EXISTS youth_profiles_status_check;
ALTER TABLE youth_profiles ADD CONSTRAINT youth_profiles_status_check
    CHECK (status IN ('ACTIVE','INACTIVE','PENDING','SUSPENDED','ARCHIVED'));

UPDATE youth_profiles
SET first_name = m.first_name,
    last_name = m.last_name,
    gender = m.gender,
    birth_date = m.birth_date,
    phone = m.phone,
    email = m.email,
    district = m.district
FROM members m
WHERE youth_profiles.member_id = m.id
  AND youth_profiles.first_name IS NULL;

CREATE TABLE IF NOT EXISTS youth_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID REFERENCES youth_groups(id),
    name VARCHAR(180) NOT NULL,
    description TEXT,
    activity_type VARCHAR(80),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ,
    location VARCHAR(180),
    responsible_member_id UUID REFERENCES members(id),
    capacity INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'PLANNED'
        CHECK (status IN ('PLANNED','CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED')),
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS youth_activity_participants (
    activity_id UUID NOT NULL REFERENCES youth_activities(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    role VARCHAR(80) NOT NULL DEFAULT 'Participant',
    registration_status VARCHAR(20) NOT NULL DEFAULT 'REGISTERED',
    attendance_status VARCHAR(16),
    notes TEXT,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(activity_id, member_id)
);

CREATE TABLE IF NOT EXISTS youth_attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID REFERENCES youth_groups(id),
    activity_id UUID REFERENCES youth_activities(id),
    title VARCHAR(180) NOT NULL,
    session_at TIMESTAMPTZ NOT NULL,
    location VARCHAR(180),
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED','CANCELLED')),
    created_by UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS youth_attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES youth_attendance_sessions(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    attendance_status VARCHAR(16) NOT NULL CHECK (attendance_status IN ('PRESENT','ABSENT','EXCUSED','LATE')),
    notes TEXT,
    recorded_by UUID REFERENCES app_users(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(session_id, member_id)
);

CREATE TABLE IF NOT EXISTS youth_leadership (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES youth_groups(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    position VARCHAR(100) NOT NULL,
    responsibilities TEXT,
    starts_on DATE NOT NULL DEFAULT CURRENT_DATE,
    ends_on DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ENDED','SUSPENDED')),
    appointed_by UUID REFERENCES app_users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ends_on IS NULL OR ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS youth_programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID REFERENCES youth_groups(id),
    name VARCHAR(180) NOT NULL,
    description TEXT,
    program_type VARCHAR(80),
    starts_on DATE,
    ends_on DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','COMPLETED','CANCELLED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS youth_enrollment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES youth_programs(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id),
    status VARCHAR(16) NOT NULL DEFAULT 'ENROLLED' CHECK (status IN ('ENROLLED','IN_PROGRESS','COMPLETED','WITHDRAWN')),
    enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
    completed_at DATE,
    notes TEXT,
    UNIQUE(program_id, member_id)
);

CREATE TABLE IF NOT EXISTS children_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES app_users(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS youth_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES app_users(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO sunday_school_classes(name, min_age, max_age, meeting_schedule, location, capacity, status)
VALUES
    ('Nursery', 3, 5, 'Sunday 09:00', 'Nursery Room', 30, 'ACTIVE'),
    ('Early Primary', 6, 8, 'Sunday 09:00', 'Room 1', 35, 'ACTIVE'),
    ('Upper Primary', 9, 12, 'Sunday 09:00', 'Room 2', 40, 'ACTIVE')
ON CONFLICT DO NOTHING;

INSERT INTO youth_groups(name, description, age_min, age_max, meeting_schedule, location, capacity, status)
VALUES
    ('Youth Fellowship', 'Primary youth fellowship and discipleship group', 13, 17, 'Saturday 14:00', 'Youth Hall', 80, 'ACTIVE'),
    ('Young Adults', 'Young adult fellowship and leadership development', 18, 35, 'Saturday 16:00', 'Fellowship Hall', 100, 'ACTIVE')
ON CONFLICT(name) DO NOTHING;
