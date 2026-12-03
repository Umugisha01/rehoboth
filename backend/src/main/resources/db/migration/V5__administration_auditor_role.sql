INSERT INTO roles (code, name, description)
VALUES ('AUDITOR', 'Authorized Auditor', 'Read-only access to the audit history')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO role_permissions (role, permission)
VALUES ('AUDITOR', 'audit:read')
ON CONFLICT DO NOTHING;
