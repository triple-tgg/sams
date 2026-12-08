-- Roster Platform: the 16 new rows of the `menus` table, for PRODUCTION.
-- Same rows as documents/Technical/MENUS_DB.json. Nothing here deletes or grants anything.
--
-- Safe to run again: a row is added only when its menuCode is missing, then section 2 sets
-- name, icon, route, parent and sortOrder to the planned values.
-- Parents are found by menuCode, because ids differ between databases. ROSTER must exist.
--
-- Staging: all 16 rows were added on the Permission Menu page on 2026-12-07 (49 -> 65 active).
-- That page picks sortOrder itself (806-813) and most rows have no icon. To give staging the
-- same numbers as production, run this file there too.
--
-- BEFORE RUNNING
--   * Not yet run on any real database. Column names come from the API (menuCode, name, icon,
--     route, parentId, sortOrder, isActive). Check them, and the quoting (PostgreSQL needs
--     "menuCode" in double quotes), against the real schema.
--   * Back up `menus`. Run inside a transaction, check section 3, then commit.
--   * Deploy the frontend that has these pages first, or the menus lead to pages not found.
-- AFTER RUNNING
--   * Tick these menus for each role on the Role page and press Save. Until then nobody
--     without full access sees them. Users must sign in again.

-- 1. Add the missing rows (groups come before their pages; isActive is copied from the parent)
INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_OVERVIEW', 'Overview', 'heroicons-outline:squares-2x2', '/roster/today', p.id, 810, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_OVERVIEW');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_TODAY', 'Today', NULL, '/roster/today', p.id, 811, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_OVERVIEW' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_TODAY');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_MY_WORK', 'My Work', NULL, '/roster/my-work', p.id, 812, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_OVERVIEW' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_MY_WORK');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_OPERATIONS', 'Roster', 'heroicons-outline:calendar', '/roster/flight-roster', p.id, 820, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_OPERATIONS');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_SCHEDULE', 'Work Schedule', NULL, '/roster/schedule', p.id, 821, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_OPERATIONS' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_SCHEDULE');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_AUTO_ROSTER', 'Auto-roster', NULL, '/roster/auto-roster', p.id, 822, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_OPERATIONS' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_AUTO_ROSTER');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_PUBLISH', 'Draft & Publish', NULL, '/roster/publish', p.id, 823, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_OPERATIONS' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_PUBLISH');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_REQUESTS', 'Requests & Events', 'heroicons-outline:inbox-stack', '/roster/requests', p.id, 830, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_REQUESTS');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_STAFF', 'Staff & Qualifications', 'heroicons-outline:identification', '/roster/certifying-staff', p.id, 840, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_STAFF');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_QUALIFICATIONS', 'Qualification Tracking', NULL, '/roster/qualifications', p.id, 841, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_STAFF' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_QUALIFICATIONS');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_REPORTING', 'Reports', 'heroicons-outline:chart-bar', '/roster/reports/coverage', p.id, 860, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_REPORTING');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_REPORTS', 'Roster Reports', NULL, '/roster/reports/coverage', p.id, 861, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_REPORTING' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_REPORTS');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_AUDIT_LOG', 'Audit Log', NULL, '/roster/reports/audit', p.id, 862, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_REPORTING' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_AUDIT_LOG');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_SETUP', 'Settings', 'heroicons-outline:cog-6-tooth', '/roster/settings/rules', p.id, 870, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_SETUP');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_SETTINGS', 'Roster Settings', NULL, '/roster/settings/rules', p.id, 871, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_SETUP' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_SETTINGS');

INSERT INTO menus (menuCode, name, icon, route, parentId, sortOrder, isActive)
SELECT 'ROSTER_ROLES', 'Roles & Access', NULL, '/roster/settings/roles', p.id, 872, p.isActive FROM menus p
WHERE p.menuCode = 'ROSTER_SETUP' AND NOT EXISTS (SELECT 1 FROM menus m WHERE m.menuCode = 'ROSTER_ROLES');

-- 2. Set the planned values on rows that were already there (for example on staging)
UPDATE menus SET name = 'Overview', icon = 'heroicons-outline:squares-2x2', route = '/roster/today', sortOrder = 810,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER') g) WHERE menuCode = 'ROSTER_OVERVIEW';
UPDATE menus SET name = 'Today', icon = NULL, route = '/roster/today', sortOrder = 811,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_OVERVIEW') g) WHERE menuCode = 'ROSTER_TODAY';
UPDATE menus SET name = 'My Work', icon = NULL, route = '/roster/my-work', sortOrder = 812,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_OVERVIEW') g) WHERE menuCode = 'ROSTER_MY_WORK';
UPDATE menus SET name = 'Roster', icon = 'heroicons-outline:calendar', route = '/roster/flight-roster', sortOrder = 820,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER') g) WHERE menuCode = 'ROSTER_OPERATIONS';
UPDATE menus SET name = 'Work Schedule', icon = NULL, route = '/roster/schedule', sortOrder = 821,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_OPERATIONS') g) WHERE menuCode = 'ROSTER_SCHEDULE';
UPDATE menus SET name = 'Auto-roster', icon = NULL, route = '/roster/auto-roster', sortOrder = 822,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_OPERATIONS') g) WHERE menuCode = 'ROSTER_AUTO_ROSTER';
UPDATE menus SET name = 'Draft & Publish', icon = NULL, route = '/roster/publish', sortOrder = 823,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_OPERATIONS') g) WHERE menuCode = 'ROSTER_PUBLISH';
UPDATE menus SET name = 'Requests & Events', icon = 'heroicons-outline:inbox-stack', route = '/roster/requests', sortOrder = 830,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER') g) WHERE menuCode = 'ROSTER_REQUESTS';
UPDATE menus SET name = 'Staff & Qualifications', icon = 'heroicons-outline:identification', route = '/roster/certifying-staff', sortOrder = 840,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER') g) WHERE menuCode = 'ROSTER_STAFF';
UPDATE menus SET name = 'Qualification Tracking', icon = NULL, route = '/roster/qualifications', sortOrder = 841,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_STAFF') g) WHERE menuCode = 'ROSTER_QUALIFICATIONS';
UPDATE menus SET name = 'Reports', icon = 'heroicons-outline:chart-bar', route = '/roster/reports/coverage', sortOrder = 860,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER') g) WHERE menuCode = 'ROSTER_REPORTING';
UPDATE menus SET name = 'Roster Reports', icon = NULL, route = '/roster/reports/coverage', sortOrder = 861,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_REPORTING') g) WHERE menuCode = 'ROSTER_REPORTS';
UPDATE menus SET name = 'Audit Log', icon = NULL, route = '/roster/reports/audit', sortOrder = 862,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_REPORTING') g) WHERE menuCode = 'ROSTER_AUDIT_LOG';
UPDATE menus SET name = 'Settings', icon = 'heroicons-outline:cog-6-tooth', route = '/roster/settings/rules', sortOrder = 870,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER') g) WHERE menuCode = 'ROSTER_SETUP';
UPDATE menus SET name = 'Roster Settings', icon = NULL, route = '/roster/settings/rules', sortOrder = 871,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_SETUP') g) WHERE menuCode = 'ROSTER_SETTINGS';
UPDATE menus SET name = 'Roles & Access', icon = NULL, route = '/roster/settings/roles', sortOrder = 872,
  parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_SETUP') g) WHERE menuCode = 'ROSTER_ROLES';

-- 3. Check: must return 16 rows, every parentCode filled in, every isActive on
SELECT m.id, m.menuCode, m.name, p.menuCode AS parentCode, m.sortOrder, m.isActive
FROM menus m LEFT JOIN menus p ON p.id = m.parentId
WHERE m.menuCode IN ('ROSTER_OVERVIEW', 'ROSTER_TODAY', 'ROSTER_MY_WORK', 'ROSTER_OPERATIONS', 'ROSTER_SCHEDULE', 'ROSTER_AUTO_ROSTER', 'ROSTER_PUBLISH', 'ROSTER_REQUESTS', 'ROSTER_STAFF', 'ROSTER_QUALIFICATIONS', 'ROSTER_REPORTING', 'ROSTER_REPORTS', 'ROSTER_AUDIT_LOG', 'ROSTER_SETUP', 'ROSTER_SETTINGS', 'ROSTER_ROLES')
ORDER BY m.sortOrder;

-- 4. OPTIONAL, not done on staging: move existing menus under the new groups.
-- It changes the sidebar users know today, so run it only when that is agreed. sortOrder stays.
-- Afterwards press Save on every role, so the new parents are recalculated.
-- UPDATE menus SET parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_OPERATIONS') g)
-- WHERE menuCode = 'FLIGHT_ROSTER';
-- UPDATE menus SET parentId = (SELECT id FROM (SELECT id FROM menus WHERE menuCode = 'ROSTER_STAFF') g)
-- WHERE menuCode IN ('CERTIFYING_STAFF', 'MECH_STAFF', 'AIRCRAFT_TYPE_SUMMARY');
-- MANPOWER_ANALYSIS stays directly under ROSTER.
