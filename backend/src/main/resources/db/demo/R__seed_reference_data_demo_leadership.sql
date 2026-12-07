-- R__seed_reference_data_demo_leadership.sql (BPA-118 checkpoint 4; plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-118.md, section 12)
-- DEMO DATA for the Leadership dashboard. Loaded ONLY by the profiles local and showcase (spring.flyway.locations adds classpath:db/demo there); never by tests or any other profile.
-- Built on the decision of the Build Lead of 7 Dec 2026, WITHOUT the approval of the Product Owner or the Business Analyst. Synthetic and labelled: created_by / updated_by are the literal 'seed-demo'.
-- File name: Flyway orders repeatable migrations by description; this one runs AFTER R__seed_reference_data_demo_dashboard.sql (it needs its Work Packs, header rows and assignment file).
-- Repeatable and idempotent: ON CONFLICT (<natural key>) DO NOTHING or WHERE NOT EXISTS. Nothing is deleted, and no existing row is changed.
-- What it adds: (1) ten synthetic Workers with the seven positions of the prototype (the existing roles stay as they are), assigned to the Released and In Progress Work Packs, so Required vs Available
-- next week has a crew by position; (2) approved leave for two of them inside next week; (3) reservations (D365 F&O PPC) for two Draft Work Packs, so "ready to release" is not zero.
-- NOT seeded, on purpose: cbs_manhour_snapshot (written by the month-end lock; the dashboard seed already leaves it out), progress retractions, FMS completion rows and a reopened week (they belong to
-- the live Epic 2 flow, and an unverified row there could change its behaviour). Needs attention shows them as zero until the flow produces them.
-- ASSUMPTION: the position names are the prototype's (docs/ui-prototype/02-Leadership-dashboard.html); the real myPeople values are not known.

-- ---- worker. SOR: myPeople (seeded copy, synthetic). Names are labelled "Worker E3xxx", never a person's name.
INSERT INTO bpa.worker (employee_ref, employee_id, name, role, designation, agency_flag, cost_centre_ref, department_ref, employee_category, work_location, grade, aramco_id, created_by, updated_by)
VALUES ('E3001', 'EMP-E3001', 'Worker E3001', 'Fitter',       'Grade 2', false, 'STRP01', 'Fabrication', 'Worker',     'Yard A', 'G2', NULL, 'seed-demo', 'seed-demo'),
       ('E3002', 'EMP-E3002', 'Worker E3002', 'Pipe Fitter',  'Grade 2', false, 'STRP01', 'Fabrication', 'Worker',     'Yard A', 'G2', NULL, 'seed-demo', 'seed-demo'),
       ('E3003', 'EMP-E3003', 'Worker E3003', 'Welder',       'Grade 3', false, 'STRP01', 'Fabrication', 'Worker',     'Yard A', 'G3', NULL, 'seed-demo', 'seed-demo'),
       ('E3004', 'EMP-E3004', 'Worker E3004', 'Grinder',      'Grade 1', true,  'STRP02', 'Fabrication', 'Contractor', 'Yard B', 'G1', NULL, 'seed-demo', 'seed-demo'),
       ('E3005', 'EMP-E3005', 'Worker E3005', 'Blaster',      'Grade 2', false, 'STRP01', 'Painting',    'Worker',     'Yard B', 'G2', NULL, 'seed-demo', 'seed-demo'),
       ('E3006', 'EMP-E3006', 'Worker E3006', 'Painter',      'Grade 2', true,  'STRP02', 'Painting',    'Contractor', 'Yard B', 'G2', NULL, 'seed-demo', 'seed-demo'),
       ('E3007', 'EMP-E3007', 'Worker E3007', 'Electrician',  'Grade 3', false, 'STRP01', 'Assembly',    'Worker',     'Yard A', 'G3', NULL, 'seed-demo', 'seed-demo'),
       ('E3008', 'EMP-E3008', 'Worker E3008', 'Fitter',       'Grade 1', false, 'STRP01', 'Assembly',    'Worker',     'Yard B', 'G1', NULL, 'seed-demo', 'seed-demo'),
       ('E3009', 'EMP-E3009', 'Worker E3009', 'Welder',       'Grade 2', true,  'STRP02', 'Fabrication', 'Contractor', 'Yard A', 'G2', NULL, 'seed-demo', 'seed-demo'),
       ('E3010', 'EMP-E3010', 'Worker E3010', 'Pipe Fitter',  'Grade 1', false, 'STRP01', 'Assembly',    'Worker',     'Yard B', 'G1', NULL, 'seed-demo', 'seed-demo')
ON CONFLICT (employee_ref) DO NOTHING;

-- ---- worker_leave. SOR: myPeople (ASSUMPTION, as the table). Approved leave inside next week of the demo clock (19 Nov 2026 is a Thursday; next week is 20 to 26 Nov).
INSERT INTO bpa.worker_leave (worker_id, leave_from, leave_to, created_by, updated_by)
SELECT k.id, v.f, v.t, 'seed-demo', 'seed-demo' FROM (VALUES ('E3003', DATE '2026-11-22', DATE '2026-11-24'), ('E3006', DATE '2026-11-20', DATE '2026-11-26')) AS v(emp, f, t)
JOIN bpa.worker k ON k.employee_ref = v.emp
WHERE NOT EXISTS (SELECT 1 FROM bpa.worker_leave x WHERE x.worker_id = k.id AND x.leave_from = v.f AND x.leave_to = v.t);

-- ---- worker_assignment: into the demo assignment file of the dashboard seed, on Work Packs that are Released or In Progress and already hold a locked journal header.
INSERT INTO bpa.worker_assignment (workpack_id, worker_id, estimated_hours, assignment_file_id, created_by, updated_by)
SELECT w.id, k.id, v.h, f.id, 'seed-demo', 'seed-demo' FROM (VALUES
       ('WP-900007', 'E3001', 40.00), ('WP-900007', 'E3002', 40.00), ('WP-900008', 'E3003', 48.00), ('WP-900008', 'E3004', 40.00), ('WP-900009', 'E3005', 40.00), ('WP-900009', 'E3006', 40.00),
       ('WP-900010', 'E3007', 48.00), ('WP-900010', 'E3008', 40.00), ('WP-900011', 'E3009', 48.00), ('WP-900011', 'E3010', 40.00)) AS v(n, emp, h)
JOIN bpa.workpack w ON w.workpack_number = v.n JOIN bpa.worker k ON k.employee_ref = v.emp JOIN bpa.assignment_file f ON f.sha256 = 'demo-seed-assignment'
ON CONFLICT (workpack_id, worker_id) DO NOTHING;
INSERT INTO bpa.worker_assignment_history (worker_assignment_id, workpack_id, worker_id, old_estimated_hours, new_estimated_hours, change_type, source_file, assignment_file_id, created_by, updated_by)
SELECT a.id, a.workpack_id, a.worker_id, 0, a.estimated_hours, 'Added', 'demo-seed-assignment.xlsx', a.assignment_file_id, 'seed-demo', 'seed-demo'
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.worker k ON k.id = a.worker_id WHERE k.employee_ref LIKE 'E30%' AND w.workpack_number LIKE 'WP-9%'
  AND NOT EXISTS (SELECT 1 FROM bpa.worker_assignment_history h WHERE h.worker_assignment_id = a.id AND h.change_type = 'Added' AND h.assignment_file_id = a.assignment_file_id);
-- the journal line and the time sheet that every assignment has (the same two statements as the dashboard seed, for the new Workers; no hours are booked)
INSERT INTO bpa.hour_journal_line (header_id, worker_id, role, designation, estimated_hours, status, created_by, updated_by)
SELECT h.id, a.worker_id, k.role, k.designation, a.estimated_hours, 'Open', 'seed-demo', 'seed-demo'
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.hour_journal_header h ON h.workpack_id = w.id JOIN bpa.worker k ON k.id = a.worker_id
WHERE w.workpack_number LIKE 'WP-9%' AND k.employee_ref LIKE 'E30%' ON CONFLICT (header_id, worker_id) DO NOTHING;
INSERT INTO bpa.digital_timesheet (worker_id, workpack_id, journal_line_id, project_ref, wbs_ref, activity_ref, cbs_code_ref, cost_centre_ref, created_by, updated_by)
SELECT a.worker_id, a.workpack_id, jl.id, b.project_ref, b.wbs_ref, w.activity_ref, c.cbs_code_ref, k.cost_centre_ref, 'seed-demo', 'seed-demo'
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.hour_journal_header h ON h.workpack_id = w.id
JOIN bpa.hour_journal_line jl ON jl.header_id = h.id AND jl.worker_id = a.worker_id JOIN bpa.worker k ON k.id = a.worker_id
JOIN bpa.activity ac ON ac.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = ac.wbs_ref LEFT JOIN bpa.cbs_activity c ON c.activity_ref = w.activity_ref
WHERE w.workpack_number LIKE 'WP-9%' AND k.employee_ref LIKE 'E30%' ON CONFLICT (worker_id, workpack_id) DO NOTHING;

-- ---- material_reservation. SOR: D365 F&O PPC (drawing_ref is Document Control, material_ref is Product Information Management). The Draft Work Packs WP-900001 and WP-900004 get a reservation
-- for each of their material lines, so the release check's materials rule holds for them (the drawing rule is the revision data's). No unique key: WHERE NOT EXISTS.
INSERT INTO bpa.material_reservation (traceability_number, drawing_ref, material_ref, created_by, updated_by)
SELECT 'TN-DEMO-' || w.workpack_number || '-' || m.material_ref, w.drawing_ref, m.material_ref, 'seed-demo', 'seed-demo'
FROM bpa.workpack w JOIN bpa.workpack_material m ON m.workpack_id = w.id
WHERE w.workpack_number IN ('WP-900001', 'WP-900004')
  AND NOT EXISTS (SELECT 1 FROM bpa.material_reservation r WHERE r.drawing_ref = w.drawing_ref AND r.material_ref = m.material_ref);
