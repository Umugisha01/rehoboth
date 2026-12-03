INSERT INTO ministries (
    ministry_code, name, short_name, description, ministry_type, category,
    status, established_at, icon, objectives, membership_settings
) VALUES (
    'MIN-008', 'Urubyiruko', 'Urubyiruko',
    'Youth Ministry',
    'MINISTRY', 'Youth', 'ACTIVE', '2026-01-01', 'Users',
    'Build Christian youth through discipleship, fellowship, leadership and service.',
    '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}'::jsonb
) ON CONFLICT (ministry_code) DO UPDATE SET
    name = EXCLUDED.name,
    short_name = EXCLUDED.short_name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    objectives = EXCLUDED.objectives,
    membership_settings = EXCLUDED.membership_settings,
    updated_at = now();

UPDATE ministries
SET objectives = 'Protect, teach and disciple children through Sunday School classes, guardians and safe check-in/out.'
WHERE name = 'Abana';

INSERT INTO ministry_custom_fields (
    ministry_id, field_key, label, field_type, options, required, sort_order, active
)
SELECT m.id, 'age_group', 'Age group', 'DROPDOWN',
       '["3-5","6-8","9-12"]'::jsonb, true, 1, true
FROM ministries m
WHERE m.name = 'Abana'
ON CONFLICT (ministry_id, field_key) DO UPDATE SET
    label = EXCLUDED.label,
    field_type = EXCLUDED.field_type,
    options = EXCLUDED.options,
    required = EXCLUDED.required;

INSERT INTO ministry_custom_fields (
    ministry_id, field_key, label, field_type, options, required, sort_order, active
)
SELECT m.id, 'guardians', 'Guardian and pickup permissions', 'TEXT',
       '[]'::jsonb, false, 2, true
FROM ministries m
WHERE m.name = 'Abana'
ON CONFLICT (ministry_id, field_key) DO UPDATE SET
    label = EXCLUDED.label,
    field_type = EXCLUDED.field_type;

INSERT INTO ministry_custom_fields (
    ministry_id, field_key, label, field_type, options, required, sort_order, active
)
SELECT m.id, 'youth_group', 'Youth group', 'DROPDOWN',
       '["Youth Fellowship","Young Adults"]'::jsonb, false, 1, true
FROM ministries m
WHERE m.name = 'Urubyiruko'
ON CONFLICT (ministry_id, field_key) DO UPDATE SET
    label = EXCLUDED.label,
    field_type = EXCLUDED.field_type,
    options = EXCLUDED.options;

INSERT INTO ministry_custom_fields (
    ministry_id, field_key, label, field_type, options, required, sort_order, active
)
SELECT m.id, 'education_level', 'Education level', 'DROPDOWN',
       '["Primary","Secondary","Tertiary","Vocational","Other"]'::jsonb, false, 2, true
FROM ministries m
WHERE m.name = 'Urubyiruko'
ON CONFLICT (ministry_id, field_key) DO UPDATE SET
    label = EXCLUDED.label,
    field_type = EXCLUDED.field_type,
    options = EXCLUDED.options;
