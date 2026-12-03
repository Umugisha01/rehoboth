ALTER TABLE visitors
    ADD COLUMN IF NOT EXISTS contact_consent BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS preferred_contact_method VARCHAR(24);

CREATE INDEX IF NOT EXISTS visitors_email_idx
    ON visitors (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS visitor_visits_history_idx
    ON visitor_visits (visitor_id, visited_at DESC);
CREATE INDEX IF NOT EXISTS follow_up_records_visitor_idx
    ON follow_up_records (visitor_id, created_at DESC) WHERE visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS pastoral_followups_due_idx
    ON pastoral_followups (due_at) WHERE completed_at IS NULL;

INSERT INTO roles (code, name, description) VALUES
    ('VISITOR_COORDINATOR', 'Visitor Coordinator', 'Manage visitor intake and consented follow-up'),
    ('PASTORAL_CARE_LEAD', 'Pastoral Care Lead', 'Manage confidential pastoral cases and follow-up'),
    ('DISCIPLESHIP_COORDINATOR', 'Discipleship Coordinator', 'Coordinate spiritual journey and discipleship programs')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO permissions (code, description) VALUES
    ('spiritual:manage', 'Manage spiritual journeys and discipleship programs')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role, permission) VALUES
    ('VISITOR_COORDINATOR', 'visitors:manage'),
    ('PASTORAL_CARE_LEAD', 'pastoral:read'),
    ('PASTORAL_CARE_LEAD', 'pastoral:write'),
    ('DISCIPLESHIP_COORDINATOR', 'members:read'),
    ('DISCIPLESHIP_COORDINATOR', 'spiritual:manage')
ON CONFLICT DO NOTHING;

CREATE TABLE spiritual_journey_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID REFERENCES members(id),
    visitor_id UUID REFERENCES visitors(id),
    stage VARCHAR(32) NOT NULL
        CHECK (stage IN ('FIRST_VISIT','FAITH_CONVERSATION','CONVERSION','DISCIPLESHIP',
                         'BAPTISM_PREPARATION','BAPTIZED','CHURCH_INTEGRATION','COMPLETED','PAUSED')),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE','PAUSED','COMPLETED')),
    mentor_id UUID REFERENCES members(id),
    next_step TEXT,
    review_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES app_users(id),
    CHECK (num_nonnulls(member_id, visitor_id) = 1)
);
CREATE INDEX spiritual_journey_member_idx ON spiritual_journey_records(member_id, started_at DESC);
CREATE INDEX spiritual_journey_visitor_idx ON spiritual_journey_records(visitor_id, started_at DESC);
CREATE INDEX spiritual_journey_due_idx ON spiritual_journey_records(status, review_at);
CREATE UNIQUE INDEX spiritual_journey_active_member_unique
    ON spiritual_journey_records(member_id) WHERE status = 'ACTIVE' AND member_id IS NOT NULL;
CREATE UNIQUE INDEX spiritual_journey_active_visitor_unique
    ON spiritual_journey_records(visitor_id) WHERE status = 'ACTIVE' AND visitor_id IS NOT NULL;

CREATE TABLE spiritual_journey_stage_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_id UUID NOT NULL REFERENCES spiritual_journey_records(id) ON DELETE CASCADE,
    previous_stage VARCHAR(32),
    new_stage VARCHAR(32) NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    changed_by UUID REFERENCES app_users(id),
    notes TEXT
);
CREATE INDEX spiritual_journey_history_idx
    ON spiritual_journey_stage_history(journey_id, changed_at DESC);

CREATE TABLE spiritual_journey_milestones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_id UUID NOT NULL REFERENCES spiritual_journey_records(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL,
    description TEXT,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    recorded_by UUID REFERENCES app_users(id),
    mentor_id UUID REFERENCES members(id)
);
CREATE INDEX spiritual_journey_milestone_idx
    ON spiritual_journey_milestones(journey_id, completed_at DESC);
