ALTER TABLE church_events
    ADD COLUMN IF NOT EXISTS registration_opens_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS registration_closes_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS church_events_schedule_idx
    ON church_events (starts_at, status);
CREATE INDEX IF NOT EXISTS church_events_ministry_idx
    ON church_events (ministry_id, starts_at);
CREATE INDEX IF NOT EXISTS event_participants_status_idx
    ON event_participants (event_id, registration_status, registered_at);

INSERT INTO roles (code, name, description) VALUES
    ('ACTIVITY_COORDINATOR', 'Activity Coordinator', 'Manage church activities, registrations and activity reports')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO permissions (code, description) VALUES
    ('activities:manage', 'Manage church activities, participants and reports')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role, permission) VALUES
    ('SUPER_ADMIN', 'activities:manage'),
    ('CHURCH_ADMIN', 'activities:manage'),
    ('PASTOR', 'activities:manage'),
    ('ACTIVITY_COORDINATOR', 'activities:manage')
ON CONFLICT DO NOTHING;
