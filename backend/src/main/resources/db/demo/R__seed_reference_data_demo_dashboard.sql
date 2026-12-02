-- R__seed_reference_data_demo_dashboard.sql (BPA-139, S1 of BPA-138; plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-139.md)
-- DEMO DATA for the dashboard. Loaded ONLY by the profiles local and showcase (spring.flyway.locations adds classpath:db/demo there); never by tests or any other profile.
-- Synthetic and labelled: created_by / updated_by are the literal 'seed-demo'; Work Pack numbers WP-900001 to WP-900032 (outside the live sequence, which starts at 1 and stops at 999999);
-- fake Camunda keys from 9e12 (real keys are about 2.25e15). These Work Packs have NO Camunda process: tasks on them cannot be completed. POST /api/v1/timesheet-processes starts
-- Book hours for an Assigned one. Dates fit the demo clock BPA_CLOCK_TODAY=2026-11-19 (docs/showcase/epic1-epic2-demo.md).
-- File name: Flyway orders repeatable migrations by description, and this one must run AFTER R__seed_reference_data.sql (it needs its activities, drawings and Workers).
-- Repeatable and idempotent: INSERT ... ON CONFLICT (<natural key>) DO NOTHING, or WHERE NOT EXISTS where the table has no usable unique key (deferred or partial). Nothing is deleted.
-- Foreign keys are resolved by natural key, never by a generated uuid. Not seeded: app_user and user_project (the persona sync), notification (needs app_user), published_message.

-- ---- a third, NOT live demo project (BPA-143 scenario 5): PRJ-142, Planned, no Work Pack. Assigning it to a user is BPA-143's decision (ASSUMPTION).
INSERT INTO bpa.project_job_code (project_ref, job_code_ref, created_by, updated_by) VALUES ('PRJ-142', 'JC-142', 'seed-demo', 'seed-demo') ON CONFLICT (project_ref) DO NOTHING;
INSERT INTO bpa.wbs (wbs_ref, project_ref, created_by, updated_by) VALUES ('15001', 'PRJ-142', 'seed-demo', 'seed-demo') ON CONFLICT (wbs_ref) DO NOTHING;
INSERT INTO bpa.activity (activity_ref, activity_name, wbs_ref, fac_crpo, fac_type, fac_name, discipline, baseline_start, baseline_end, budgeted_units, created_by, updated_by)
VALUES ('A-2401', 'Synthetic piping skid K-01', '15001', '142', 'Skid', 'K-01', 'Piping', DATE '2027-02-01', DATE '2027-03-15', 600.00, 'seed-demo', 'seed-demo')
ON CONFLICT (activity_ref) DO NOTHING;

-- ---- project_info. SOR: D365 F&O Project Management (seeded copy; stage and health are STORED TEXT from the source, never computed here).
INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by)
VALUES ('PRJ-139', 'Synthetic Module Package A', 'In Progress', 'On track', 'seed-demo', 'seed-demo'),
       ('PRJ-140', 'Synthetic Skid Package B', 'In Progress', 'Slightly behind', 'seed-demo', 'seed-demo'),
       ('PRJ-142', 'Synthetic Skid Package C', 'Planned', 'Not started', 'seed-demo', 'seed-demo')
ON CONFLICT (project_ref) DO NOTHING;

-- ---- yard. SOR: myPeople (ASSUMPTION; FMS is the other candidate): the supervisor of a Worker's yard (worker.work_location). Synthetic names.
INSERT INTO bpa.yard (work_location, supervisor_employee_ref, supervisor_name, created_by, updated_by)
VALUES ('Yard A', 'E1301', 'Synthetic Yard Supervisor A', 'seed-demo', 'seed-demo'),
       ('Yard B', 'E1302', 'Synthetic Yard Supervisor B', 'seed-demo', 'seed-demo')
ON CONFLICT (work_location) DO NOTHING;

-- ---- activity_plan_week. SOR: P6 via D365 PMS (seeded copy). Planned hours IN each week ending Thursday: explicit SYNTHETIC values (no spread is computed by the application).
INSERT INTO bpa.activity_plan_week (activity_ref, week_ending, planned_hours, created_by, updated_by)
VALUES ('A-2201', DATE '2026-10-29', 72.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-11-05', 108.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-11-12', 132.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-11-19', 144.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-11-26', 144.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-12-03', 132.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-12-10', 108.00, 'seed-demo', 'seed-demo'),
       ('A-2201', DATE '2026-12-17', 84.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-10-29', 48.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-11-05', 72.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-11-12', 88.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-11-19', 96.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-11-26', 96.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-12-03', 88.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-12-10', 72.00, 'seed-demo', 'seed-demo'),
       ('A-2202', DATE '2026-12-17', 56.00, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-10-29', 57.03, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-11-05', 85.55, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-11-12', 104.56, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-11-19', 114.06, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-11-26', 114.06, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-12-03', 104.56, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-12-10', 85.55, 'seed-demo', 'seed-demo'),
       ('A-2203', DATE '2026-12-17', 66.54, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-10-29', 38.40, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-11-05', 57.60, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-11-12', 70.40, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-11-19', 76.80, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-11-26', 76.80, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-12-03', 70.40, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-12-10', 57.60, 'seed-demo', 'seed-demo'),
       ('A-2204', DATE '2026-12-17', 44.80, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-10-29', 90.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-11-05', 135.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-11-12', 165.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-11-19', 180.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-11-26', 180.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-12-03', 165.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-12-10', 135.00, 'seed-demo', 'seed-demo'),
       ('A-2205', DATE '2026-12-17', 105.00, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-10-29', 43.20, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-11-05', 64.80, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-11-12', 79.20, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-11-19', 86.40, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-11-26', 86.40, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-12-03', 79.20, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-12-10', 64.80, 'seed-demo', 'seed-demo'),
       ('A-2206', DATE '2026-12-17', 50.40, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-10-29', 30.62, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-11-05', 45.92, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-11-12', 56.13, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-11-19', 61.23, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-11-26', 61.23, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-12-03', 56.13, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-12-10', 45.92, 'seed-demo', 'seed-demo'),
       ('A-2207', DATE '2026-12-17', 35.72, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-10-29', 18.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-11-05', 27.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-11-12', 33.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-11-19', 36.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-11-26', 36.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-12-03', 33.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-12-10', 27.00, 'seed-demo', 'seed-demo'),
       ('A-2208', DATE '2026-12-17', 21.00, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-10-29', 24.60, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-11-05', 36.90, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-11-12', 45.10, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-11-19', 49.20, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-11-26', 49.20, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-12-03', 45.10, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-12-10', 36.90, 'seed-demo', 'seed-demo'),
       ('A-2209', DATE '2026-12-17', 28.70, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-10-29', 72.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-11-05', 108.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-11-12', 132.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-11-19', 144.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-11-26', 144.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-12-03', 132.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-12-10', 108.00, 'seed-demo', 'seed-demo'),
       ('A-2301', DATE '2026-12-17', 84.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-10-29', 36.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-11-05', 54.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-11-12', 66.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-11-19', 72.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-11-26', 72.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-12-03', 66.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-12-10', 54.00, 'seed-demo', 'seed-demo'),
       ('A-2401', DATE '2026-12-17', 42.00, 'seed-demo', 'seed-demo')
ON CONFLICT (activity_ref, week_ending) DO NOTHING;

-- ---- Workers: a few agency Workers (only a row the reference seed wrote) and more approved leave (myPeople, ASSUMPTION)
UPDATE bpa.worker SET agency_flag = true, updated_at = now(), updated_by = 'seed-demo' WHERE employee_ref IN ('E1206', 'E1208') AND agency_flag = false;
INSERT INTO bpa.worker_leave (worker_id, leave_from, leave_to, created_by, updated_by)
SELECT w.id, v.f, v.t, 'seed-demo', 'seed-demo' FROM (VALUES ('E1099', DATE '2026-11-18', DATE '2026-11-20'), ('E1204', DATE '2026-11-26', DATE '2026-11-30')) v(ref, f, t)
JOIN bpa.worker w ON w.employee_ref = v.ref
WHERE NOT EXISTS (SELECT 1 FROM bpa.worker_leave l WHERE l.worker_id = w.id AND l.leave_from = v.f AND l.leave_to = v.t);

-- ---- workpack: 22 for PRJ-139 (4 Draft, 5 Released, 10 In Progress, 3 Completed) and 10 for PRJ-140 (2, 2, 5, 1); never on A-2299 or A-2301
INSERT INTO bpa.workpack (workpack_number, activity_ref, drawing_ref, department_ref, completion_date, status, assignment_state, process_instance_key, created_by, updated_by)
VALUES ('WP-900001', 'A-2202', 'DWG-119', 'Painting', DATE '2026-12-11', 'Draft', NULL, 9000000000001, 'seed-demo', 'seed-demo'),
       ('WP-900002', 'A-2203', 'DWG-121', 'Assembly', DATE '2026-12-12', 'Draft', NULL, 9000000000002, 'seed-demo', 'seed-demo'),
       ('WP-900003', 'A-2204', 'DWG-130', 'Fabrication', DATE '2026-12-13', 'Draft', NULL, 9000000000003, 'seed-demo', 'seed-demo'),
       ('WP-900004', 'A-2205', 'DWG-118', 'Painting', DATE '2026-12-14', 'Draft', NULL, 9000000000004, 'seed-demo', 'seed-demo'),
       ('WP-900005', 'A-2209', 'DWG-119', 'Assembly', DATE '2026-12-15', 'Released', 'AwaitingFile', 9000000000005, 'seed-demo', 'seed-demo'),
       ('WP-900006', 'A-2201', 'DWG-121', 'Fabrication', DATE '2026-12-16', 'Released', 'AwaitingFile', 9000000000006, 'seed-demo', 'seed-demo'),
       ('WP-900007', 'A-2202', 'DWG-130', 'Painting', DATE '2026-12-17', 'Released', 'Assigned', 9000000000007, 'seed-demo', 'seed-demo'),
       ('WP-900008', 'A-2203', 'DWG-118', 'Assembly', DATE '2026-12-18', 'Released', 'Assigned', 9000000000008, 'seed-demo', 'seed-demo'),
       ('WP-900009', 'A-2204', 'DWG-119', 'Fabrication', DATE '2026-12-19', 'Released', 'Assigned', 9000000000009, 'seed-demo', 'seed-demo'),
       ('WP-900010', 'A-2205', 'DWG-121', 'Painting', DATE '2026-12-20', 'In Progress', 'Assigned', 9000000000010, 'seed-demo', 'seed-demo'),
       ('WP-900011', 'A-2209', 'DWG-130', 'Assembly', DATE '2026-12-21', 'In Progress', 'Assigned', 9000000000011, 'seed-demo', 'seed-demo'),
       ('WP-900012', 'A-2201', 'DWG-118', 'Fabrication', DATE '2026-12-22', 'In Progress', 'Assigned', 9000000000012, 'seed-demo', 'seed-demo'),
       ('WP-900013', 'A-2202', 'DWG-119', 'Painting', DATE '2026-12-23', 'In Progress', 'Assigned', 9000000000013, 'seed-demo', 'seed-demo'),
       ('WP-900014', 'A-2203', 'DWG-121', 'Assembly', DATE '2026-12-24', 'In Progress', 'Assigned', 9000000000014, 'seed-demo', 'seed-demo'),
       ('WP-900015', 'A-2204', 'DWG-130', 'Fabrication', DATE '2026-12-25', 'In Progress', 'Assigned', 9000000000015, 'seed-demo', 'seed-demo'),
       ('WP-900016', 'A-2205', 'DWG-118', 'Painting', DATE '2026-12-26', 'In Progress', 'Assigned', 9000000000016, 'seed-demo', 'seed-demo'),
       ('WP-900017', 'A-2209', 'DWG-119', 'Assembly', DATE '2026-12-27', 'In Progress', 'Assigned', 9000000000017, 'seed-demo', 'seed-demo'),
       ('WP-900018', 'A-2201', 'DWG-121', 'Fabrication', DATE '2026-12-10', 'In Progress', 'Assigned', 9000000000018, 'seed-demo', 'seed-demo'),
       ('WP-900019', 'A-2202', 'DWG-130', 'Painting', DATE '2026-12-11', 'In Progress', 'Assigned', 9000000000019, 'seed-demo', 'seed-demo'),
       ('WP-900020', 'A-2203', 'DWG-118', 'Assembly', DATE '2026-12-12', 'Completed', 'Assigned', 9000000000020, 'seed-demo', 'seed-demo'),
       ('WP-900021', 'A-2204', 'DWG-119', 'Fabrication', DATE '2026-12-13', 'Completed', 'Assigned', 9000000000021, 'seed-demo', 'seed-demo'),
       ('WP-900022', 'A-2205', 'DWG-121', 'Painting', DATE '2026-12-14', 'Completed', 'Assigned', 9000000000022, 'seed-demo', 'seed-demo'),
       ('WP-900023', 'A-2208', 'DWG-141', 'Assembly', DATE '2026-12-15', 'Draft', NULL, 9000000000023, 'seed-demo', 'seed-demo'),
       ('WP-900024', 'A-2206', 'DWG-140', 'Fabrication', DATE '2026-12-16', 'Draft', NULL, 9000000000024, 'seed-demo', 'seed-demo'),
       ('WP-900025', 'A-2207', 'DWG-141', 'Painting', DATE '2026-12-17', 'Released', 'AwaitingFile', 9000000000025, 'seed-demo', 'seed-demo'),
       ('WP-900026', 'A-2208', 'DWG-140', 'Assembly', DATE '2026-12-18', 'Released', 'Assigned', 9000000000026, 'seed-demo', 'seed-demo'),
       ('WP-900027', 'A-2206', 'DWG-141', 'Fabrication', DATE '2026-12-19', 'In Progress', 'Assigned', 9000000000027, 'seed-demo', 'seed-demo'),
       ('WP-900028', 'A-2207', 'DWG-140', 'Painting', DATE '2026-12-20', 'In Progress', 'Assigned', 9000000000028, 'seed-demo', 'seed-demo'),
       ('WP-900029', 'A-2208', 'DWG-141', 'Assembly', DATE '2026-12-21', 'In Progress', 'Assigned', 9000000000029, 'seed-demo', 'seed-demo'),
       ('WP-900030', 'A-2206', 'DWG-140', 'Fabrication', DATE '2026-12-22', 'In Progress', 'Assigned', 9000000000030, 'seed-demo', 'seed-demo'),
       ('WP-900031', 'A-2207', 'DWG-141', 'Painting', DATE '2026-12-23', 'In Progress', 'Assigned', 9000000000031, 'seed-demo', 'seed-demo'),
       ('WP-900032', 'A-2208', 'DWG-140', 'Assembly', DATE '2026-12-24', 'Completed', 'Assigned', 9000000000032, 'seed-demo', 'seed-demo')
ON CONFLICT (workpack_number) DO NOTHING;

INSERT INTO bpa.workpack_phase (workpack_id, phase, manhours, created_by, updated_by)
SELECT w.id, v.phase, v.manhours, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900001', 'Engineering', 80.00), ('WP-900001', 'Cutting', 140.00), ('WP-900002', 'Engineering', 120.00), ('WP-900002', 'Cutting', 70.00), ('WP-900002', 'Welding', 130.00), ('WP-900003', 'Engineering', 50.00), ('WP-900003', 'Cutting', 110.00), ('WP-900003', 'Welding', 60.00), ('WP-900003', 'Finishing', 120.00), ('WP-900004', 'Engineering', 90.00), ('WP-900005', 'Engineering', 130.00), ('WP-900005', 'Cutting', 80.00), ('WP-900006', 'Engineering', 60.00), ('WP-900006', 'Cutting', 120.00), ('WP-900006', 'Welding', 70.00), ('WP-900007', 'Engineering', 100.00), ('WP-900007', 'Cutting', 50.00), ('WP-900007', 'Welding', 110.00), ('WP-900007', 'Finishing', 60.00), ('WP-900008', 'Engineering', 140.00), ('WP-900009', 'Engineering', 70.00), ('WP-900009', 'Cutting', 130.00), ('WP-900010', 'Engineering', 110.00), ('WP-900010', 'Cutting', 60.00), ('WP-900010', 'Welding', 120.00), ('WP-900011', 'Engineering', 40.00), ('WP-900011', 'Cutting', 100.00), ('WP-900011', 'Welding', 50.00), ('WP-900011', 'Finishing', 110.00), ('WP-900012', 'Engineering', 80.00), ('WP-900013', 'Engineering', 120.00), ('WP-900013', 'Cutting', 70.00), ('WP-900014', 'Engineering', 50.00), ('WP-900014', 'Cutting', 110.00), ('WP-900014', 'Welding', 60.00), ('WP-900015', 'Engineering', 90.00), ('WP-900015', 'Cutting', 40.00), ('WP-900015', 'Welding', 100.00), ('WP-900015', 'Finishing', 50.00), ('WP-900016', 'Engineering', 130.00), ('WP-900017', 'Engineering', 60.00), ('WP-900017', 'Cutting', 120.00), ('WP-900018', 'Engineering', 100.00), ('WP-900018', 'Cutting', 50.00), ('WP-900018', 'Welding', 110.00), ('WP-900019', 'Engineering', 140.00), ('WP-900019', 'Cutting', 90.00), ('WP-900019', 'Welding', 40.00), ('WP-900019', 'Finishing', 100.00), ('WP-900020', 'Engineering', 70.00), ('WP-900021', 'Engineering', 110.00), ('WP-900021', 'Cutting', 60.00), ('WP-900022', 'Engineering', 40.00), ('WP-900022', 'Cutting', 100.00), ('WP-900022', 'Welding', 50.00), ('WP-900023', 'Engineering', 80.00), ('WP-900023', 'Cutting', 140.00), ('WP-900023', 'Welding', 90.00), ('WP-900023', 'Finishing', 40.00), ('WP-900024', 'Engineering', 120.00), ('WP-900025', 'Engineering', 50.00), ('WP-900025', 'Cutting', 110.00), ('WP-900026', 'Engineering', 90.00), ('WP-900026', 'Cutting', 40.00), ('WP-900026', 'Welding', 100.00), ('WP-900027', 'Engineering', 130.00), ('WP-900027', 'Cutting', 80.00), ('WP-900027', 'Welding', 140.00), ('WP-900027', 'Finishing', 90.00), ('WP-900028', 'Engineering', 60.00), ('WP-900029', 'Engineering', 100.00), ('WP-900029', 'Cutting', 50.00), ('WP-900030', 'Engineering', 140.00), ('WP-900030', 'Cutting', 90.00), ('WP-900030', 'Welding', 40.00), ('WP-900031', 'Engineering', 70.00), ('WP-900031', 'Cutting', 130.00), ('WP-900031', 'Welding', 80.00), ('WP-900031', 'Finishing', 140.00), ('WP-900032', 'Engineering', 110.00)) v(n, phase, manhours) JOIN bpa.workpack w ON w.workpack_number = v.n
ON CONFLICT (workpack_id, phase) DO NOTHING;

-- workpack_material: its unique key is deferred (no ON CONFLICT target), so WHERE NOT EXISTS
INSERT INTO bpa.workpack_material (workpack_id, material_ref, phase, created_by, updated_by)
SELECT w.id, v.m, v.phase, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900001', 'Engineering', 'MAT-FLG-02'), ('WP-900001', 'Cutting', 'MAT-PLATE-12'), ('WP-900002', 'Engineering', 'MAT-PLATE-12'), ('WP-900002', 'Cutting', 'MAT-PIPE-08'), ('WP-900002', 'Welding', 'MAT-VLV-01'), ('WP-900003', 'Engineering', 'MAT-PIPE-08'), ('WP-900003', 'Cutting', 'MAT-VLV-01'), ('WP-900003', 'Welding', 'MAT-BOLT-04'), ('WP-900003', 'Finishing', 'MAT-ELB-03'), ('WP-900004', 'Engineering', 'MAT-VLV-01'), ('WP-900005', 'Engineering', 'MAT-BOLT-04'), ('WP-900005', 'Cutting', 'MAT-ELB-03'), ('WP-900006', 'Engineering', 'MAT-ELB-03'), ('WP-900006', 'Cutting', 'MAT-GSK-05'), ('WP-900006', 'Welding', 'MAT-BEAM-07'), ('WP-900007', 'Engineering', 'MAT-GSK-05'), ('WP-900007', 'Cutting', 'MAT-BEAM-07'), ('WP-900007', 'Welding', 'MAT-WELD-09'), ('WP-900007', 'Finishing', 'MAT-PIPE-06'), ('WP-900008', 'Engineering', 'MAT-BEAM-07'), ('WP-900009', 'Engineering', 'MAT-WELD-09'), ('WP-900009', 'Cutting', 'MAT-PIPE-06'), ('WP-900010', 'Engineering', 'MAT-PIPE-06'), ('WP-900010', 'Cutting', 'MAT-FLG-02'), ('WP-900010', 'Welding', 'MAT-PLATE-12'), ('WP-900011', 'Engineering', 'MAT-FLG-02'), ('WP-900011', 'Cutting', 'MAT-PLATE-12'), ('WP-900011', 'Welding', 'MAT-PIPE-08'), ('WP-900011', 'Finishing', 'MAT-VLV-01'), ('WP-900012', 'Engineering', 'MAT-PLATE-12'), ('WP-900013', 'Engineering', 'MAT-PIPE-08'), ('WP-900013', 'Cutting', 'MAT-VLV-01'), ('WP-900014', 'Engineering', 'MAT-VLV-01'), ('WP-900014', 'Cutting', 'MAT-BOLT-04'), ('WP-900014', 'Welding', 'MAT-ELB-03'), ('WP-900015', 'Engineering', 'MAT-BOLT-04'), ('WP-900015', 'Cutting', 'MAT-ELB-03'), ('WP-900015', 'Welding', 'MAT-GSK-05'), ('WP-900015', 'Finishing', 'MAT-BEAM-07'), ('WP-900016', 'Engineering', 'MAT-ELB-03'), ('WP-900017', 'Engineering', 'MAT-GSK-05'), ('WP-900017', 'Cutting', 'MAT-BEAM-07'), ('WP-900018', 'Engineering', 'MAT-BEAM-07'), ('WP-900018', 'Cutting', 'MAT-WELD-09'), ('WP-900018', 'Welding', 'MAT-PIPE-06'), ('WP-900019', 'Engineering', 'MAT-WELD-09'), ('WP-900019', 'Cutting', 'MAT-PIPE-06'), ('WP-900019', 'Welding', 'MAT-FLG-02'), ('WP-900019', 'Finishing', 'MAT-PLATE-12'), ('WP-900020', 'Engineering', 'MAT-PIPE-06'), ('WP-900021', 'Engineering', 'MAT-FLG-02'), ('WP-900021', 'Cutting', 'MAT-PLATE-12'), ('WP-900022', 'Engineering', 'MAT-PLATE-12'), ('WP-900022', 'Cutting', 'MAT-PIPE-08'), ('WP-900022', 'Welding', 'MAT-VLV-01'), ('WP-900023', 'Engineering', 'MAT-PIPE-08'), ('WP-900023', 'Cutting', 'MAT-VLV-01'), ('WP-900023', 'Welding', 'MAT-BOLT-04'), ('WP-900023', 'Finishing', 'MAT-ELB-03'), ('WP-900024', 'Engineering', 'MAT-VLV-01'), ('WP-900025', 'Engineering', 'MAT-BOLT-04'), ('WP-900025', 'Cutting', 'MAT-ELB-03'), ('WP-900026', 'Engineering', 'MAT-ELB-03'), ('WP-900026', 'Cutting', 'MAT-GSK-05'), ('WP-900026', 'Welding', 'MAT-BEAM-07'), ('WP-900027', 'Engineering', 'MAT-GSK-05'), ('WP-900027', 'Cutting', 'MAT-BEAM-07'), ('WP-900027', 'Welding', 'MAT-WELD-09'), ('WP-900027', 'Finishing', 'MAT-PIPE-06'), ('WP-900028', 'Engineering', 'MAT-BEAM-07'), ('WP-900029', 'Engineering', 'MAT-WELD-09'), ('WP-900029', 'Cutting', 'MAT-PIPE-06'), ('WP-900030', 'Engineering', 'MAT-PIPE-06'), ('WP-900030', 'Cutting', 'MAT-FLG-02'), ('WP-900030', 'Welding', 'MAT-PLATE-12'), ('WP-900031', 'Engineering', 'MAT-FLG-02'), ('WP-900031', 'Cutting', 'MAT-PLATE-12'), ('WP-900031', 'Welding', 'MAT-PIPE-08'), ('WP-900031', 'Finishing', 'MAT-VLV-01'), ('WP-900032', 'Engineering', 'MAT-PLATE-12')) v(n, phase, m) JOIN bpa.workpack w ON w.workpack_number = v.n
WHERE NOT EXISTS (SELECT 1 FROM bpa.workpack_material x WHERE x.workpack_id = w.id AND x.phase = v.phase AND x.material_ref = v.m);

-- release flow records for every Work Pack that is not a Draft: schedule, locked journal header, sign-off, print (a placeholder file: a download is not a real PDF)
INSERT INTO bpa.workpack_schedule (workpack_id, planned_start_date, planned_end_date, scheduled_by, created_by, updated_by)
SELECT w.id, v.s, v.e, 'production-planner', 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900005', DATE '2026-11-07', DATE '2026-11-28'), ('WP-900006', DATE '2026-11-08', DATE '2026-11-23'), ('WP-900007', DATE '2026-11-09', DATE '2026-11-24'), ('WP-900008', DATE '2026-11-10', DATE '2026-11-25'), ('WP-900009', DATE '2026-11-11', DATE '2026-11-26'), ('WP-900010', DATE '2026-11-02', DATE '2026-11-27'), ('WP-900011', DATE '2026-11-03', DATE '2026-11-28'), ('WP-900012', DATE '2026-11-04', DATE '2026-11-23'), ('WP-900013', DATE '2026-11-05', DATE '2026-11-24'), ('WP-900014', DATE '2026-11-06', DATE '2026-11-25'), ('WP-900015', DATE '2026-11-07', DATE '2026-11-26'), ('WP-900016', DATE '2026-11-08', DATE '2026-11-27'), ('WP-900017', DATE '2026-11-09', DATE '2026-11-28'), ('WP-900018', DATE '2026-11-10', DATE '2026-11-23'), ('WP-900019', DATE '2026-11-11', DATE '2026-11-24'), ('WP-900020', DATE '2026-11-02', DATE '2026-11-25'), ('WP-900021', DATE '2026-11-03', DATE '2026-11-26'), ('WP-900022', DATE '2026-11-04', DATE '2026-11-27'), ('WP-900025', DATE '2026-11-07', DATE '2026-11-24'), ('WP-900026', DATE '2026-11-08', DATE '2026-11-25'), ('WP-900027', DATE '2026-11-09', DATE '2026-11-26'), ('WP-900028', DATE '2026-11-10', DATE '2026-11-27'), ('WP-900029', DATE '2026-11-11', DATE '2026-11-28'), ('WP-900030', DATE '2026-11-02', DATE '2026-11-23'), ('WP-900031', DATE '2026-11-03', DATE '2026-11-24'), ('WP-900032', DATE '2026-11-04', DATE '2026-11-25')) v(n, s, e)
JOIN bpa.workpack w ON w.workpack_number = v.n ON CONFLICT (workpack_id) DO NOTHING;
INSERT INTO bpa.hour_journal_header (workpack_id, estimated_manhours, locked, created_by, updated_by)
SELECT w.id, v.mh, true, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900005', 210.00), ('WP-900006', 250.00), ('WP-900007', 320.00), ('WP-900008', 140.00), ('WP-900009', 200.00), ('WP-900010', 290.00), ('WP-900011', 300.00), ('WP-900012', 80.00), ('WP-900013', 190.00), ('WP-900014', 220.00), ('WP-900015', 280.00), ('WP-900016', 130.00), ('WP-900017', 180.00), ('WP-900018', 260.00), ('WP-900019', 370.00), ('WP-900020', 70.00), ('WP-900021', 170.00), ('WP-900022', 190.00), ('WP-900025', 160.00), ('WP-900026', 230.00), ('WP-900027', 440.00), ('WP-900028', 60.00), ('WP-900029', 150.00), ('WP-900030', 270.00), ('WP-900031', 420.00), ('WP-900032', 110.00)) v(n, mh)
JOIN bpa.workpack w ON w.workpack_number = v.n ON CONFLICT (workpack_id) DO NOTHING;
INSERT INTO bpa.release_signoff (workpack_id, task_key, decision, signed_off_by, signed_off_at, created_by, updated_by)
SELECT w.id, v.k, 'Approved', 'project-engineer', v.t, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900005', 9100000000005, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900006', 9100000000006, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900007', 9100000000007, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900008', 9100000000008, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900009', 9100000000009, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900010', 9100000000010, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900011', 9100000000011, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900012', 9100000000012, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900013', 9100000000013, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900014', 9100000000014, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900015', 9100000000015, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900016', 9100000000016, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900017', 9100000000017, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900018', 9100000000018, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900019', 9100000000019, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900020', 9100000000020, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900021', 9100000000021, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900022', 9100000000022, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900025', 9100000000025, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900026', 9100000000026, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900027', 9100000000027, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900028', 9100000000028, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900029', 9100000000029, TIMESTAMPTZ '2026-11-03 08:00:00+00'), ('WP-900030', 9100000000030, TIMESTAMPTZ '2026-11-01 08:00:00+00'), ('WP-900031', 9100000000031, TIMESTAMPTZ '2026-11-02 08:00:00+00'), ('WP-900032', 9100000000032, TIMESTAMPTZ '2026-11-03 08:00:00+00')) v(n, k, t)
JOIN bpa.workpack w ON w.workpack_number = v.n ON CONFLICT (task_key) DO NOTHING;
INSERT INTO bpa.workpack_print (workpack_id, file, sha256, generated_at, created_by, updated_by)
SELECT w.id, '\x44454d4f'::bytea, 'demo-seed-' || w.workpack_number, TIMESTAMPTZ '2026-11-04 08:00:00+00', 'seed-demo', 'seed-demo'
FROM bpa.workpack w WHERE w.workpack_number IN ('WP-900005', 'WP-900006', 'WP-900007', 'WP-900008', 'WP-900009', 'WP-900010', 'WP-900011', 'WP-900012', 'WP-900013', 'WP-900014', 'WP-900015', 'WP-900016', 'WP-900017', 'WP-900018', 'WP-900019', 'WP-900020', 'WP-900021', 'WP-900022', 'WP-900025', 'WP-900026', 'WP-900027', 'WP-900028', 'WP-900029', 'WP-900030', 'WP-900031', 'WP-900032') ON CONFLICT (workpack_id) DO NOTHING;

-- assignment: one demo file, the 12 seeded Workers spread 2 to 4 per Assigned Work Pack
INSERT INTO bpa.assignment_file (file_name, sha256, uploaded_by, received_at, outcome, created_by, updated_by)
SELECT 'demo-seed-assignment.xlsx', 'demo-seed-assignment', 'production-team', TIMESTAMPTZ '2026-11-05 09:00:00+00', 'Accepted', 'seed-demo', 'seed-demo'
WHERE NOT EXISTS (SELECT 1 FROM bpa.assignment_file f WHERE f.sha256 = 'demo-seed-assignment');
INSERT INTO bpa.worker_assignment (workpack_id, worker_id, estimated_hours, assignment_file_id, created_by, updated_by)
SELECT w.id, k.id, v.h, f.id, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900007', 'E1206', 48.00), ('WP-900007', 'E1207', 56.00), ('WP-900007', 'E1208', 64.00), ('WP-900008', 'E1021', 56.00), ('WP-900008', 'E1099', 64.00), ('WP-900008', 'E1150', 32.00), ('WP-900008', 'E2001', 40.00), ('WP-900009', 'E2001', 64.00), ('WP-900009', 'E1201', 32.00), ('WP-900010', 'E1203', 32.00), ('WP-900010', 'E1204', 40.00), ('WP-900010', 'E1205', 48.00), ('WP-900011', 'E1206', 40.00), ('WP-900011', 'E1207', 48.00), ('WP-900011', 'E1208', 56.00), ('WP-900011', 'E1021', 64.00), ('WP-900012', 'E1021', 48.00), ('WP-900012', 'E1099', 56.00), ('WP-900013', 'E2001', 56.00), ('WP-900013', 'E1201', 64.00), ('WP-900013', 'E1202', 32.00), ('WP-900014', 'E1203', 64.00), ('WP-900014', 'E1204', 32.00), ('WP-900014', 'E1205', 40.00), ('WP-900014', 'E1206', 48.00), ('WP-900015', 'E1206', 32.00), ('WP-900015', 'E1207', 40.00), ('WP-900016', 'E1021', 40.00), ('WP-900016', 'E1099', 48.00), ('WP-900016', 'E1150', 56.00), ('WP-900017', 'E2001', 48.00), ('WP-900017', 'E1201', 56.00), ('WP-900017', 'E1202', 64.00), ('WP-900017', 'E1203', 32.00), ('WP-900018', 'E1203', 56.00), ('WP-900018', 'E1204', 64.00), ('WP-900019', 'E1206', 64.00), ('WP-900019', 'E1207', 32.00), ('WP-900019', 'E1208', 40.00), ('WP-900020', 'E1021', 32.00), ('WP-900020', 'E1099', 40.00), ('WP-900020', 'E1150', 48.00), ('WP-900020', 'E2001', 56.00), ('WP-900021', 'E2001', 40.00), ('WP-900021', 'E1201', 48.00), ('WP-900022', 'E1203', 48.00), ('WP-900022', 'E1204', 56.00), ('WP-900022', 'E1205', 64.00), ('WP-900026', 'E1203', 40.00), ('WP-900026', 'E1204', 48.00), ('WP-900026', 'E1205', 56.00), ('WP-900026', 'E1206', 64.00), ('WP-900027', 'E1206', 48.00), ('WP-900027', 'E1207', 56.00), ('WP-900028', 'E1021', 56.00), ('WP-900028', 'E1099', 64.00), ('WP-900028', 'E1150', 32.00), ('WP-900029', 'E2001', 64.00), ('WP-900029', 'E1201', 32.00), ('WP-900029', 'E1202', 40.00), ('WP-900029', 'E1203', 48.00), ('WP-900030', 'E1203', 32.00), ('WP-900030', 'E1204', 40.00), ('WP-900031', 'E1206', 40.00), ('WP-900031', 'E1207', 48.00), ('WP-900031', 'E1208', 56.00), ('WP-900032', 'E1021', 48.00), ('WP-900032', 'E1099', 56.00), ('WP-900032', 'E1150', 64.00), ('WP-900032', 'E2001', 32.00)) v(n, emp, h)
JOIN bpa.workpack w ON w.workpack_number = v.n JOIN bpa.worker k ON k.employee_ref = v.emp JOIN bpa.assignment_file f ON f.sha256 = 'demo-seed-assignment'
ON CONFLICT (workpack_id, worker_id) DO NOTHING;
INSERT INTO bpa.worker_assignment_history (worker_assignment_id, workpack_id, worker_id, old_estimated_hours, new_estimated_hours, change_type, source_file, assignment_file_id, created_by, updated_by)
SELECT a.id, a.workpack_id, a.worker_id, 0, a.estimated_hours, 'Added', 'demo-seed-assignment.xlsx', a.assignment_file_id, 'seed-demo', 'seed-demo'
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id WHERE w.workpack_number LIKE 'WP-9%'
  AND NOT EXISTS (SELECT 1 FROM bpa.worker_assignment_history h WHERE h.worker_assignment_id = a.id AND h.change_type = 'Added' AND h.assignment_file_id = a.assignment_file_id);
-- one journal line and one time sheet per (Worker, Work Pack); the time sheet needs its journal line
INSERT INTO bpa.hour_journal_line (header_id, worker_id, role, designation, estimated_hours, status, created_by, updated_by)
SELECT h.id, a.worker_id, k.role, k.designation, a.estimated_hours, CASE WHEN w.status = 'Completed' THEN 'Closed' ELSE 'Open' END, 'seed-demo', 'seed-demo'
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.hour_journal_header h ON h.workpack_id = w.id JOIN bpa.worker k ON k.id = a.worker_id
WHERE w.workpack_number LIKE 'WP-9%' ON CONFLICT (header_id, worker_id) DO NOTHING;
INSERT INTO bpa.digital_timesheet (worker_id, workpack_id, journal_line_id, project_ref, wbs_ref, activity_ref, cbs_code_ref, cost_centre_ref, created_by, updated_by)
SELECT a.worker_id, a.workpack_id, jl.id, b.project_ref, b.wbs_ref, w.activity_ref, c.cbs_code_ref, k.cost_centre_ref, 'seed-demo', 'seed-demo'
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.hour_journal_header h ON h.workpack_id = w.id
JOIN bpa.hour_journal_line jl ON jl.header_id = h.id AND jl.worker_id = a.worker_id JOIN bpa.worker k ON k.id = a.worker_id
JOIN bpa.activity ac ON ac.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = ac.wbs_ref LEFT JOIN bpa.cbs_activity c ON c.activity_ref = w.activity_ref
WHERE w.workpack_number LIKE 'WP-9%' ON CONFLICT (worker_id, workpack_id) DO NOTHING;

-- ---- progress periods: weeks 44 to 46 Locked, week 47 open (CutOff); cut-off Thursday 23:59 Asia/Riyadh (= 20:59 UTC)
INSERT INTO bpa.progress_period (week_ending, cut_off_at, status, locked_at, week_approved_by, week_approved_at, process_instance_key, created_by, updated_by)
VALUES (DATE '2026-10-29', TIMESTAMPTZ '2026-10-29 20:59:00+00', 'Locked', TIMESTAMPTZ '2026-10-30 05:00:00+00', 'project-manager', TIMESTAMPTZ '2026-10-30 04:00:00+00', 9300000000001, 'seed-demo', 'seed-demo'),
       (DATE '2026-11-05', TIMESTAMPTZ '2026-11-05 20:59:00+00', 'Locked', TIMESTAMPTZ '2026-11-06 05:00:00+00', 'project-manager', TIMESTAMPTZ '2026-11-06 04:00:00+00', 9300000000002, 'seed-demo', 'seed-demo'),
       (DATE '2026-11-12', TIMESTAMPTZ '2026-11-12 20:59:00+00', 'Locked', TIMESTAMPTZ '2026-11-13 05:00:00+00', 'project-manager', TIMESTAMPTZ '2026-11-13 04:00:00+00', 9300000000003, 'seed-demo', 'seed-demo'),
       (DATE '2026-11-19', TIMESTAMPTZ '2026-11-19 20:59:00+00', 'CutOff', NULL, NULL, NULL, 9300000000004, 'seed-demo', 'seed-demo')
ON CONFLICT (week_ending) DO NOTHING;

-- ---- hours submissions (every stage and every outcome) and their decisions (legal combinations only; reasons where required)
INSERT INTO bpa.hours_submission (workpack_id, process_instance_key, round_no, submitted_by, submitted_at, stage, outcome, created_by, updated_by)
SELECT w.id, v.pk, v.r, 'supervisor', v.t, v.stage, v.outcome, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900010', 9200000000010, 1, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'Closed', 'Approved'), ('WP-900010', 9200000000010, 5, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900010', 9200000000010, 4, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Ppc', NULL), ('WP-900011', 9200000000011, 5, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900011', 9200000000011, 1, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Closed', 'Approved'), ('WP-900011', 9200000000011, 4, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'Ppc', NULL), ('WP-900011', 9200000000011, 2, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'Closed', 'Returned'), ('WP-900011', 9200000000011, 6, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Timekeeper', NULL), ('WP-900012', 9200000000012, 1, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'Closed', 'Approved'), ('WP-900012', 9200000000012, 4, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'Ppc', NULL), ('WP-900012', 9200000000012, 2, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'Closed', 'Returned'), ('WP-900012', 9200000000012, 6, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'Timekeeper', NULL), ('WP-900012', 9200000000012, 3, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Closed', 'Rejected'), ('WP-900013', 9200000000013, 1, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'Closed', 'Approved'), ('WP-900013', 9200000000013, 4, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Ppc', NULL), ('WP-900013', 9200000000013, 6, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'Timekeeper', NULL), ('WP-900013', 9200000000013, 5, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900013', 9200000000013, 3, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Closed', 'Rejected'), ('WP-900014', 9200000000014, 6, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'Timekeeper', NULL), ('WP-900014', 9200000000014, 5, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900014', 9200000000014, 1, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'Closed', 'Approved'), ('WP-900014', 9200000000014, 4, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'Ppc', NULL), ('WP-900014', 9200000000014, 3, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Closed', 'Rejected'), ('WP-900014', 9200000000014, 2, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'Closed', 'Returned'), ('WP-900015', 9200000000015, 1, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Closed', 'Approved'), ('WP-900015', 9200000000015, 5, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900015', 9200000000015, 3, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'Closed', 'Rejected'), ('WP-900015', 9200000000015, 4, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Ppc', NULL), ('WP-900015', 9200000000015, 2, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'Closed', 'Returned'), ('WP-900016', 9200000000016, 1, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'Closed', 'Approved'), ('WP-900016', 9200000000016, 5, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900016', 9200000000016, 4, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'Ppc', NULL), ('WP-900017', 9200000000017, 1, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Closed', 'Approved'), ('WP-900017', 9200000000017, 5, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900017', 9200000000017, 4, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Ppc', NULL), ('WP-900017', 9200000000017, 6, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'Timekeeper', NULL), ('WP-900018', 9200000000018, 4, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'Ppc', NULL), ('WP-900018', 9200000000018, 6, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Timekeeper', NULL), ('WP-900018', 9200000000018, 3, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'Closed', 'Rejected'), ('WP-900018', 9200000000018, 1, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'Closed', 'Approved'), ('WP-900018', 9200000000018, 5, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900019', 9200000000019, 6, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'Timekeeper', NULL), ('WP-900019', 9200000000019, 1, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Closed', 'Approved'), ('WP-900019', 9200000000019, 5, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900019', 9200000000019, 4, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Ppc', NULL), ('WP-900020', 9200000000020, 1, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'Closed', 'Approved'), ('WP-900021', 9200000000021, 1, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'Closed', 'Approved'), ('WP-900022', 9200000000022, 1, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Closed', 'Approved'), ('WP-900027', 9200000000027, 1, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'Closed', 'Approved'), ('WP-900027', 9200000000027, 4, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'Ppc', NULL), ('WP-900027', 9200000000027, 6, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'Timekeeper', NULL), ('WP-900027', 9200000000027, 5, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900028', 9200000000028, 6, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Timekeeper', NULL), ('WP-900028', 9200000000028, 1, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'Closed', 'Approved'), ('WP-900028', 9200000000028, 3, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Closed', 'Rejected'), ('WP-900028', 9200000000028, 5, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900028', 9200000000028, 2, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'Closed', 'Returned'), ('WP-900029', 9200000000029, 1, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Closed', 'Approved'), ('WP-900029', 9200000000029, 5, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900029', 9200000000029, 6, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'Timekeeper', NULL), ('WP-900029', 9200000000029, 3, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'Closed', 'Rejected'), ('WP-900029', 9200000000029, 4, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'Ppc', NULL), ('WP-900029', 9200000000029, 2, TIMESTAMPTZ '2026-11-10 06:00:00+00', 'Closed', 'Returned'), ('WP-900030', 9200000000030, 1, TIMESTAMPTZ '2026-11-11 06:00:00+00', 'Closed', 'Approved'), ('WP-900030', 9200000000030, 2, TIMESTAMPTZ '2026-11-12 06:00:00+00', 'Closed', 'Returned'), ('WP-900030', 9200000000030, 5, TIMESTAMPTZ '2026-11-13 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900031', 9200000000031, 6, TIMESTAMPTZ '2026-11-14 06:00:00+00', 'Timekeeper', NULL), ('WP-900031', 9200000000031, 1, TIMESTAMPTZ '2026-11-15 06:00:00+00', 'Closed', 'Approved'), ('WP-900031', 9200000000031, 4, TIMESTAMPTZ '2026-11-16 06:00:00+00', 'Ppc', NULL), ('WP-900031', 9200000000031, 3, TIMESTAMPTZ '2026-11-17 06:00:00+00', 'Closed', 'Rejected'), ('WP-900031', 9200000000031, 5, TIMESTAMPTZ '2026-11-08 06:00:00+00', 'ProductionSupervisor', NULL), ('WP-900032', 9200000000032, 1, TIMESTAMPTZ '2026-11-09 06:00:00+00', 'Closed', 'Approved')) v(n, pk, r, t, stage, outcome)
JOIN bpa.workpack w ON w.workpack_number = v.n ON CONFLICT (process_instance_key, round_no) DO NOTHING;

INSERT INTO bpa.hours_decision (hours_submission_id, step, decision, reason, task_key, decided_by, decided_at, created_by, updated_by)
SELECT hs.id, v.step, v.decision, v.reason, v.k, v.by, v.t, 'seed-demo', 'seed-demo' FROM (VALUES ('WP-900010', 1, 'Timekeeper', 'Validated', NULL, 9400000000001, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900010', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000002, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900010', 1, 'Ppc', 'Approved', NULL, 9400000000003, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900010', 5, 'Timekeeper', 'Validated', NULL, 9400000000004, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900010', 4, 'Timekeeper', 'Validated', NULL, 9400000000005, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900010', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000006, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900011', 5, 'Timekeeper', 'Validated', NULL, 9400000000007, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900011', 1, 'Timekeeper', 'Validated', NULL, 9400000000008, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900011', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000009, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900011', 1, 'Ppc', 'Approved', NULL, 9400000000010, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900011', 4, 'Timekeeper', 'Validated', NULL, 9400000000011, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900011', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000012, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900011', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000013, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900012', 1, 'Timekeeper', 'Validated', NULL, 9400000000014, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900012', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000015, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900012', 1, 'Ppc', 'Approved', NULL, 9400000000016, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900012', 4, 'Timekeeper', 'Validated', NULL, 9400000000017, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900012', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000018, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900012', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000019, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900012', 3, 'Timekeeper', 'Validated', NULL, 9400000000020, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900012', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000021, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900013', 1, 'Timekeeper', 'Validated', NULL, 9400000000022, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900013', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000023, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900013', 1, 'Ppc', 'Approved', NULL, 9400000000024, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900013', 4, 'Timekeeper', 'Validated', NULL, 9400000000025, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900013', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000026, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900013', 5, 'Timekeeper', 'Validated', NULL, 9400000000027, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900013', 3, 'Timekeeper', 'Validated', NULL, 9400000000028, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900013', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000029, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900014', 5, 'Timekeeper', 'Validated', NULL, 9400000000030, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900014', 1, 'Timekeeper', 'Validated', NULL, 9400000000031, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900014', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000032, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900014', 1, 'Ppc', 'Approved', NULL, 9400000000033, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900014', 4, 'Timekeeper', 'Validated', NULL, 9400000000034, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900014', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000035, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900014', 3, 'Timekeeper', 'Validated', NULL, 9400000000036, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900014', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000037, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900014', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000038, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900015', 1, 'Timekeeper', 'Validated', NULL, 9400000000039, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900015', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000040, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900015', 1, 'Ppc', 'Approved', NULL, 9400000000041, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900015', 5, 'Timekeeper', 'Validated', NULL, 9400000000042, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900015', 3, 'Timekeeper', 'Validated', NULL, 9400000000043, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900015', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000044, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900015', 4, 'Timekeeper', 'Validated', NULL, 9400000000045, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900015', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000046, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900015', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000047, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900016', 1, 'Timekeeper', 'Validated', NULL, 9400000000048, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900016', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000049, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900016', 1, 'Ppc', 'Approved', NULL, 9400000000050, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900016', 5, 'Timekeeper', 'Validated', NULL, 9400000000051, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900016', 4, 'Timekeeper', 'Validated', NULL, 9400000000052, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900016', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000053, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900017', 1, 'Timekeeper', 'Validated', NULL, 9400000000054, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900017', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000055, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900017', 1, 'Ppc', 'Approved', NULL, 9400000000056, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900017', 5, 'Timekeeper', 'Validated', NULL, 9400000000057, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900017', 4, 'Timekeeper', 'Validated', NULL, 9400000000058, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900017', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000059, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900018', 4, 'Timekeeper', 'Validated', NULL, 9400000000060, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900018', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000061, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900018', 3, 'Timekeeper', 'Validated', NULL, 9400000000062, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900018', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000063, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900018', 1, 'Timekeeper', 'Validated', NULL, 9400000000064, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900018', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000065, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900018', 1, 'Ppc', 'Approved', NULL, 9400000000066, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900018', 5, 'Timekeeper', 'Validated', NULL, 9400000000067, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900019', 1, 'Timekeeper', 'Validated', NULL, 9400000000068, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900019', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000069, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900019', 1, 'Ppc', 'Approved', NULL, 9400000000070, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900019', 5, 'Timekeeper', 'Validated', NULL, 9400000000071, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900019', 4, 'Timekeeper', 'Validated', NULL, 9400000000072, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900019', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000073, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900020', 1, 'Timekeeper', 'Validated', NULL, 9400000000074, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900020', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000075, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900020', 1, 'Ppc', 'Approved', NULL, 9400000000076, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900021', 1, 'Timekeeper', 'Validated', NULL, 9400000000077, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900021', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000078, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900021', 1, 'Ppc', 'Approved', NULL, 9400000000079, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900022', 1, 'Timekeeper', 'Validated', NULL, 9400000000080, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900022', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000081, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900022', 1, 'Ppc', 'Approved', NULL, 9400000000082, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900027', 1, 'Timekeeper', 'Validated', NULL, 9400000000083, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900027', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000084, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900027', 1, 'Ppc', 'Approved', NULL, 9400000000085, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900027', 4, 'Timekeeper', 'Validated', NULL, 9400000000086, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900027', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000087, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900027', 5, 'Timekeeper', 'Validated', NULL, 9400000000088, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900028', 1, 'Timekeeper', 'Validated', NULL, 9400000000089, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900028', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000090, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900028', 1, 'Ppc', 'Approved', NULL, 9400000000091, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900028', 3, 'Timekeeper', 'Validated', NULL, 9400000000092, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900028', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000093, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900028', 5, 'Timekeeper', 'Validated', NULL, 9400000000094, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900028', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000095, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900029', 1, 'Timekeeper', 'Validated', NULL, 9400000000096, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900029', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000097, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900029', 1, 'Ppc', 'Approved', NULL, 9400000000098, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900029', 5, 'Timekeeper', 'Validated', NULL, 9400000000099, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900029', 3, 'Timekeeper', 'Validated', NULL, 9400000000100, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900029', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000101, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900029', 4, 'Timekeeper', 'Validated', NULL, 9400000000102, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900029', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000103, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900029', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000104, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900030', 1, 'Timekeeper', 'Validated', NULL, 9400000000105, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900030', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000106, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900030', 1, 'Ppc', 'Approved', NULL, 9400000000107, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900030', 2, 'Timekeeper', 'Returned', 'Demo: hours do not match the Work Pack phases', 9400000000108, 'timekeeper', TIMESTAMPTZ '2026-11-12 10:00:00+00'), ('WP-900030', 5, 'Timekeeper', 'Validated', NULL, 9400000000109, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900031', 1, 'Timekeeper', 'Validated', NULL, 9400000000110, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900031', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000111, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900031', 1, 'Ppc', 'Approved', NULL, 9400000000112, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00'), ('WP-900031', 4, 'Timekeeper', 'Validated', NULL, 9400000000113, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900031', 4, 'ProductionSupervisor', 'Approved', NULL, 9400000000114, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900031', 3, 'Timekeeper', 'Validated', NULL, 9400000000115, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900031', 3, 'ProductionSupervisor', 'Rejected', 'Demo: Worker was not on site', 9400000000116, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900031', 5, 'Timekeeper', 'Validated', NULL, 9400000000117, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900032', 1, 'Timekeeper', 'Validated', NULL, 9400000000118, 'timekeeper', TIMESTAMPTZ '2026-11-12 08:00:00+00'), ('WP-900032', 1, 'ProductionSupervisor', 'Approved', NULL, 9400000000119, 'production-supervisor', TIMESTAMPTZ '2026-11-12 14:00:00+00'), ('WP-900032', 1, 'Ppc', 'Approved', NULL, 9400000000120, 'ppc-team', TIMESTAMPTZ '2026-11-12 20:00:00+00')) v(n, r, step, decision, reason, k, by, t)
JOIN bpa.workpack w ON w.workpack_number = v.n JOIN bpa.hours_submission hs ON hs.workpack_id = w.id AND hs.round_no = v.r
ON CONFLICT (task_key) DO NOTHING;

-- ---- time sheet lines: 331 lines, work dates 26 Oct to 19 Nov 2026, every status; hours_submission_id set exactly when the line is not a Draft
INSERT INTO bpa.digital_timesheet_line (digital_timesheet_id, work_date, phase, hours, status, hours_submission_id, entry_source, created_by, updated_by)
SELECT t.id, v.d, v.ph, v.h, v.st, hs.id, 'Form', 'seed-demo', 'seed-demo'
FROM (VALUES ('WP-900010', 'E1203', DATE '2026-10-29', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900010', 'E1203', DATE '2026-11-03', 'Welding', 7.00, 'Approved', 1),
       ('WP-900010', 'E1203', DATE '2026-11-08', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900010', 'E1203', DATE '2026-11-12', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900010', 'E1203', DATE '2026-11-17', 'Welding', 6.00, 'Submitted', 5),
       ('WP-900010', 'E1203', DATE '2026-10-27', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900010', 'E1203', DATE '2026-11-01', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900010', 'E1204', DATE '2026-11-02', 'Welding', 7.50, 'Approved', 1),
       ('WP-900010', 'E1204', DATE '2026-11-07', 'Engineering', 8.00, 'Submitted', 4),
       ('WP-900010', 'E1204', DATE '2026-11-11', 'Cutting', 6.00, 'Submitted', 5),
       ('WP-900010', 'E1204', DATE '2026-11-16', 'Welding', 6.50, 'Submitted', 5),
       ('WP-900010', 'E1204', DATE '2026-10-26', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900010', 'E1204', DATE '2026-10-31', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900010', 'E1204', DATE '2026-11-04', 'Welding', 8.00, 'Approved', 1),
       ('WP-900010', 'E1205', DATE '2026-11-05', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900010', 'E1205', DATE '2026-11-10', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900010', 'E1205', DATE '2026-11-15', 'Welding', 7.00, 'Submitted', 5),
       ('WP-900010', 'E1205', DATE '2026-11-19', 'Engineering', 7.50, 'Draft', NULL::int),
       ('WP-900010', 'E1205', DATE '2026-10-29', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900010', 'E1205', DATE '2026-11-03', 'Welding', 6.00, 'Approved', 1),
       ('WP-900010', 'E1205', DATE '2026-11-08', 'Engineering', 6.50, 'Submitted', 4),
       ('WP-900011', 'E1206', DATE '2026-11-09', 'Engineering', 7.00, 'Submitted', 5),
       ('WP-900011', 'E1206', DATE '2026-11-14', 'Cutting', 7.50, 'Submitted', 5),
       ('WP-900011', 'E1206', DATE '2026-11-18', 'Welding', 8.00, 'Draft', NULL::int),
       ('WP-900011', 'E1206', DATE '2026-10-28', 'Finishing', 6.00, 'Approved', 1),
       ('WP-900011', 'E1206', DATE '2026-11-02', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900011', 'E1206', DATE '2026-11-07', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900011', 'E1206', DATE '2026-11-11', 'Welding', 7.50, 'Approved', 1),
       ('WP-900011', 'E1207', DATE '2026-11-12', 'Cutting', 8.00, 'Submitted', 4),
       ('WP-900011', 'E1207', DATE '2026-11-17', 'Welding', 6.00, 'Draft', NULL::int),
       ('WP-900011', 'E1207', DATE '2026-10-27', 'Finishing', 6.50, 'Approved', 1),
       ('WP-900011', 'E1207', DATE '2026-11-01', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900011', 'E1207', DATE '2026-11-05', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900011', 'E1207', DATE '2026-11-10', 'Welding', 8.00, 'Submitted', 5),
       ('WP-900011', 'E1207', DATE '2026-11-15', 'Finishing', 6.00, 'Submitted', 5),
       ('WP-900011', 'E1208', DATE '2026-11-16', 'Welding', 6.50, 'Draft', NULL::int),
       ('WP-900011', 'E1208', DATE '2026-10-26', 'Finishing', 7.00, 'Approved', 1),
       ('WP-900011', 'E1208', DATE '2026-10-31', 'Engineering', 7.50, 'Returned', 2),
       ('WP-900011', 'E1208', DATE '2026-11-04', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900011', 'E1208', DATE '2026-11-09', 'Welding', 6.00, 'Approved', 1),
       ('WP-900011', 'E1208', DATE '2026-11-14', 'Finishing', 6.50, 'Submitted', 5),
       ('WP-900011', 'E1208', DATE '2026-11-18', 'Engineering', 7.00, 'Draft', NULL::int),
       ('WP-900011', 'E1021', DATE '2026-11-19', 'Finishing', 7.50, 'Submitted', 6),
       ('WP-900011', 'E1021', DATE '2026-10-29', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900011', 'E1021', DATE '2026-11-03', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900011', 'E1021', DATE '2026-11-08', 'Welding', 6.50, 'Submitted', 5),
       ('WP-900011', 'E1021', DATE '2026-11-12', 'Finishing', 7.00, 'Approved', 1),
       ('WP-900011', 'E1021', DATE '2026-11-17', 'Engineering', 7.50, 'Draft', NULL::int),
       ('WP-900011', 'E1021', DATE '2026-10-27', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900012', 'E1021', DATE '2026-10-28', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900012', 'E1021', DATE '2026-11-02', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900012', 'E1021', DATE '2026-11-07', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900012', 'E1021', DATE '2026-11-11', 'Engineering', 7.50, 'Submitted', 4),
       ('WP-900012', 'E1021', DATE '2026-11-16', 'Engineering', 8.00, 'Draft', NULL::int),
       ('WP-900012', 'E1021', DATE '2026-10-26', 'Engineering', 6.00, 'Returned', 2),
       ('WP-900012', 'E1021', DATE '2026-10-31', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900012', 'E1099', DATE '2026-11-01', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900012', 'E1099', DATE '2026-11-05', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900012', 'E1099', DATE '2026-11-10', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900012', 'E1099', DATE '2026-11-15', 'Engineering', 6.00, 'Draft', NULL::int),
       ('WP-900012', 'E1099', DATE '2026-11-19', 'Engineering', 6.50, 'Submitted', 6),
       ('WP-900012', 'E1099', DATE '2026-10-29', 'Engineering', 7.00, 'Rejected', 3),
       ('WP-900012', 'E1099', DATE '2026-11-03', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900013', 'E2001', DATE '2026-11-04', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900013', 'E2001', DATE '2026-11-09', 'Cutting', 6.00, 'Submitted', 4),
       ('WP-900013', 'E2001', DATE '2026-11-14', 'Engineering', 6.50, 'Draft', NULL::int),
       ('WP-900013', 'E2001', DATE '2026-11-18', 'Cutting', 7.00, 'Submitted', 6),
       ('WP-900013', 'E2001', DATE '2026-10-28', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900013', 'E2001', DATE '2026-11-02', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900013', 'E2001', DATE '2026-11-07', 'Engineering', 6.00, 'Submitted', 5),
       ('WP-900013', 'E1201', DATE '2026-11-08', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900013', 'E1201', DATE '2026-11-12', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900013', 'E1201', DATE '2026-11-17', 'Cutting', 7.50, 'Submitted', 6),
       ('WP-900013', 'E1201', DATE '2026-10-27', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900013', 'E1201', DATE '2026-11-01', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900013', 'E1201', DATE '2026-11-05', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900013', 'E1201', DATE '2026-11-10', 'Cutting', 7.00, 'Submitted', 4),
       ('WP-900013', 'E1202', DATE '2026-11-11', 'Engineering', 7.50, 'Submitted', 5),
       ('WP-900013', 'E1202', DATE '2026-11-16', 'Cutting', 8.00, 'Submitted', 6),
       ('WP-900013', 'E1202', DATE '2026-10-26', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900013', 'E1202', DATE '2026-10-31', 'Cutting', 6.50, 'Rejected', 3),
       ('WP-900013', 'E1202', DATE '2026-11-04', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900013', 'E1202', DATE '2026-11-09', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900013', 'E1202', DATE '2026-11-14', 'Engineering', 8.00, 'Draft', NULL::int),
       ('WP-900014', 'E1203', DATE '2026-11-15', 'Cutting', 6.00, 'Submitted', 6),
       ('WP-900014', 'E1203', DATE '2026-11-19', 'Welding', 6.50, 'Submitted', 5),
       ('WP-900014', 'E1203', DATE '2026-10-29', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900014', 'E1203', DATE '2026-11-03', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900014', 'E1203', DATE '2026-11-08', 'Welding', 8.00, 'Submitted', 4),
       ('WP-900014', 'E1203', DATE '2026-11-12', 'Engineering', 6.00, 'Submitted', 5),
       ('WP-900014', 'E1203', DATE '2026-11-17', 'Cutting', 6.50, 'Submitted', 6),
       ('WP-900014', 'E1204', DATE '2026-11-18', 'Welding', 7.00, 'Submitted', 5),
       ('WP-900014', 'E1204', DATE '2026-10-28', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900014', 'E1204', DATE '2026-11-02', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900014', 'E1204', DATE '2026-11-07', 'Welding', 6.00, 'Approved', 1),
       ('WP-900014', 'E1204', DATE '2026-11-11', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900014', 'E1204', DATE '2026-11-16', 'Cutting', 7.00, 'Submitted', 6),
       ('WP-900014', 'E1204', DATE '2026-10-26', 'Welding', 7.50, 'Approved', 1),
       ('WP-900014', 'E1205', DATE '2026-10-27', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900014', 'E1205', DATE '2026-11-01', 'Cutting', 6.00, 'Rejected', 3),
       ('WP-900014', 'E1205', DATE '2026-11-05', 'Welding', 6.50, 'Approved', 1),
       ('WP-900014', 'E1205', DATE '2026-11-10', 'Engineering', 7.00, 'Submitted', 5),
       ('WP-900014', 'E1205', DATE '2026-11-15', 'Cutting', 7.50, 'Submitted', 6),
       ('WP-900014', 'E1205', DATE '2026-11-19', 'Welding', 8.00, 'Submitted', 5),
       ('WP-900014', 'E1205', DATE '2026-10-29', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900014', 'E1206', DATE '2026-10-31', 'Cutting', 6.50, 'Returned', 2),
       ('WP-900014', 'E1206', DATE '2026-11-04', 'Welding', 7.00, 'Approved', 1),
       ('WP-900014', 'E1206', DATE '2026-11-09', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900014', 'E1206', DATE '2026-11-14', 'Cutting', 8.00, 'Submitted', 6),
       ('WP-900014', 'E1206', DATE '2026-11-18', 'Welding', 6.00, 'Submitted', 5),
       ('WP-900014', 'E1206', DATE '2026-10-28', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900014', 'E1206', DATE '2026-11-02', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900015', 'E1206', DATE '2026-11-03', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900015', 'E1206', DATE '2026-11-08', 'Welding', 8.00, 'Submitted', 5),
       ('WP-900015', 'E1206', DATE '2026-11-12', 'Finishing', 6.00, 'Approved', 1),
       ('WP-900015', 'E1206', DATE '2026-11-17', 'Engineering', 6.50, 'Submitted', 5),
       ('WP-900015', 'E1206', DATE '2026-10-27', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900015', 'E1206', DATE '2026-11-01', 'Welding', 7.50, 'Approved', 1),
       ('WP-900015', 'E1206', DATE '2026-11-05', 'Finishing', 8.00, 'Rejected', 3),
       ('WP-900015', 'E1207', DATE '2026-11-07', 'Welding', 6.00, 'Approved', 1),
       ('WP-900015', 'E1207', DATE '2026-11-11', 'Finishing', 6.50, 'Submitted', 4),
       ('WP-900015', 'E1207', DATE '2026-11-16', 'Engineering', 7.00, 'Submitted', 5),
       ('WP-900015', 'E1207', DATE '2026-10-26', 'Cutting', 7.50, 'Returned', 2),
       ('WP-900015', 'E1207', DATE '2026-10-31', 'Welding', 8.00, 'Approved', 1),
       ('WP-900015', 'E1207', DATE '2026-11-04', 'Finishing', 6.00, 'Approved', 1),
       ('WP-900015', 'E1207', DATE '2026-11-09', 'Engineering', 6.50, 'Submitted', 5),
       ('WP-900016', 'E1021', DATE '2026-11-10', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900016', 'E1021', DATE '2026-11-15', 'Engineering', 7.50, 'Submitted', 5),
       ('WP-900016', 'E1021', DATE '2026-11-19', 'Engineering', 8.00, 'Draft', NULL::int),
       ('WP-900016', 'E1021', DATE '2026-10-29', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900016', 'E1021', DATE '2026-11-03', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900016', 'E1021', DATE '2026-11-08', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900016', 'E1021', DATE '2026-11-12', 'Engineering', 7.50, 'Submitted', 4),
       ('WP-900016', 'E1099', DATE '2026-11-14', 'Engineering', 8.00, 'Submitted', 5),
       ('WP-900016', 'E1099', DATE '2026-11-18', 'Engineering', 6.00, 'Draft', NULL::int),
       ('WP-900016', 'E1099', DATE '2026-10-28', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900016', 'E1099', DATE '2026-11-02', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900016', 'E1099', DATE '2026-11-07', 'Engineering', 7.50, 'Submitted', 5),
       ('WP-900016', 'E1099', DATE '2026-11-11', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900016', 'E1099', DATE '2026-11-16', 'Engineering', 6.00, 'Submitted', 5),
       ('WP-900016', 'E1150', DATE '2026-11-17', 'Engineering', 6.50, 'Draft', NULL::int),
       ('WP-900016', 'E1150', DATE '2026-10-27', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900016', 'E1150', DATE '2026-11-01', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900016', 'E1150', DATE '2026-11-05', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900016', 'E1150', DATE '2026-11-10', 'Engineering', 6.00, 'Submitted', 4),
       ('WP-900016', 'E1150', DATE '2026-11-15', 'Engineering', 6.50, 'Submitted', 5),
       ('WP-900016', 'E1150', DATE '2026-11-19', 'Engineering', 7.00, 'Draft', NULL::int),
       ('WP-900017', 'E2001', DATE '2026-10-26', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900017', 'E2001', DATE '2026-10-31', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900017', 'E2001', DATE '2026-11-04', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900017', 'E2001', DATE '2026-11-09', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900017', 'E2001', DATE '2026-11-14', 'Engineering', 7.00, 'Submitted', 5),
       ('WP-900017', 'E2001', DATE '2026-11-18', 'Cutting', 7.50, 'Draft', NULL::int),
       ('WP-900017', 'E2001', DATE '2026-10-28', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900017', 'E1201', DATE '2026-10-29', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900017', 'E1201', DATE '2026-11-03', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900017', 'E1201', DATE '2026-11-08', 'Cutting', 7.00, 'Submitted', 4),
       ('WP-900017', 'E1201', DATE '2026-11-12', 'Engineering', 7.50, 'Submitted', 5),
       ('WP-900017', 'E1201', DATE '2026-11-17', 'Cutting', 8.00, 'Draft', NULL::int),
       ('WP-900017', 'E1201', DATE '2026-10-27', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900017', 'E1201', DATE '2026-11-01', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900017', 'E1202', DATE '2026-11-02', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900017', 'E1202', DATE '2026-11-07', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900017', 'E1202', DATE '2026-11-11', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900017', 'E1202', DATE '2026-11-16', 'Cutting', 6.00, 'Draft', NULL::int),
       ('WP-900017', 'E1202', DATE '2026-10-26', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900017', 'E1202', DATE '2026-10-31', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900017', 'E1202', DATE '2026-11-04', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900017', 'E1203', DATE '2026-11-05', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900017', 'E1203', DATE '2026-11-10', 'Engineering', 6.00, 'Submitted', 5),
       ('WP-900017', 'E1203', DATE '2026-11-15', 'Cutting', 6.50, 'Draft', NULL::int),
       ('WP-900017', 'E1203', DATE '2026-11-19', 'Engineering', 7.00, 'Submitted', 6),
       ('WP-900018', 'E1203', DATE '2026-11-09', 'Welding', 7.50, 'Submitted', 4),
       ('WP-900018', 'E1203', DATE '2026-11-14', 'Engineering', 8.00, 'Draft', NULL::int),
       ('WP-900018', 'E1203', DATE '2026-11-18', 'Cutting', 6.00, 'Submitted', 6),
       ('WP-900018', 'E1203', DATE '2026-10-28', 'Welding', 6.50, 'Rejected', 3),
       ('WP-900018', 'E1203', DATE '2026-11-02', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900018', 'E1203', DATE '2026-11-07', 'Cutting', 7.50, 'Submitted', 5),
       ('WP-900018', 'E1203', DATE '2026-11-11', 'Welding', 8.00, 'Approved', 1),
       ('WP-900018', 'E1204', DATE '2026-11-12', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900018', 'E1204', DATE '2026-11-17', 'Cutting', 6.50, 'Submitted', 6),
       ('WP-900018', 'E1204', DATE '2026-10-27', 'Welding', 7.00, 'Approved', 1),
       ('WP-900018', 'E1204', DATE '2026-11-01', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900018', 'E1204', DATE '2026-11-05', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900018', 'E1204', DATE '2026-11-10', 'Welding', 6.00, 'Submitted', 4),
       ('WP-900018', 'E1204', DATE '2026-11-15', 'Engineering', 6.50, 'Draft', NULL::int),
       ('WP-900019', 'E1206', DATE '2026-11-16', 'Engineering', 7.00, 'Submitted', 6),
       ('WP-900019', 'E1206', DATE '2026-10-26', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900019', 'E1206', DATE '2026-10-31', 'Welding', 8.00, 'Approved', 1),
       ('WP-900019', 'E1206', DATE '2026-11-04', 'Finishing', 6.00, 'Approved', 1),
       ('WP-900019', 'E1207', DATE '2026-11-19', 'Cutting', 6.50, 'Submitted', 5),
       ('WP-900019', 'E1207', DATE '2026-10-29', 'Welding', 7.00, 'Approved', 1),
       ('WP-900019', 'E1207', DATE '2026-11-03', 'Finishing', 7.50, 'Approved', 1),
       ('WP-900019', 'E1207', DATE '2026-11-08', 'Engineering', 8.00, 'Submitted', 5),
       ('WP-900019', 'E1207', DATE '2026-11-12', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900019', 'E1207', DATE '2026-11-17', 'Welding', 6.50, 'Submitted', 6),
       ('WP-900019', 'E1207', DATE '2026-10-27', 'Finishing', 7.00, 'Approved', 1),
       ('WP-900019', 'E1208', DATE '2026-10-28', 'Welding', 7.50, 'Approved', 1),
       ('WP-900019', 'E1208', DATE '2026-11-02', 'Finishing', 8.00, 'Approved', 1),
       ('WP-900019', 'E1208', DATE '2026-11-07', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900019', 'E1208', DATE '2026-11-11', 'Cutting', 6.50, 'Submitted', 4),
       ('WP-900019', 'E1208', DATE '2026-11-16', 'Welding', 7.00, 'Submitted', 6),
       ('WP-900019', 'E1208', DATE '2026-10-26', 'Finishing', 7.50, 'Approved', 1),
       ('WP-900019', 'E1208', DATE '2026-10-31', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900020', 'E1021', DATE '2026-11-10', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900020', 'E1021', DATE '2026-10-27', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900020', 'E1021', DATE '2026-11-01', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900020', 'E1021', DATE '2026-11-05', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900020', 'E1099', DATE '2026-10-26', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900020', 'E1099', DATE '2026-10-31', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900020', 'E1099', DATE '2026-11-04', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900020', 'E1099', DATE '2026-11-09', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900020', 'E1150', DATE '2026-10-29', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900020', 'E1150', DATE '2026-11-03', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900020', 'E1150', DATE '2026-11-08', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900020', 'E1150', DATE '2026-11-12', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900020', 'E2001', DATE '2026-11-02', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900020', 'E2001', DATE '2026-11-07', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900020', 'E2001', DATE '2026-11-11', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900021', 'E2001', DATE '2026-11-05', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900021', 'E2001', DATE '2026-11-10', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900021', 'E2001', DATE '2026-10-27', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900021', 'E2001', DATE '2026-11-01', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900021', 'E1201', DATE '2026-11-09', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900021', 'E1201', DATE '2026-10-26', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900021', 'E1201', DATE '2026-10-31', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900021', 'E1201', DATE '2026-11-04', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900022', 'E1204', DATE '2026-10-28', 'Welding', 7.50, 'Approved', 1),
       ('WP-900022', 'E1205', DATE '2026-11-01', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900022', 'E1205', DATE '2026-10-27', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900022', 'E1205', DATE '2026-11-01', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900027', 'E1206', DATE '2026-11-07', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900027', 'E1206', DATE '2026-11-11', 'Cutting', 7.50, 'Submitted', 4),
       ('WP-900027', 'E1206', DATE '2026-11-16', 'Welding', 8.00, 'Draft', NULL::int),
       ('WP-900027', 'E1206', DATE '2026-10-26', 'Finishing', 6.00, 'Approved', 1),
       ('WP-900027', 'E1206', DATE '2026-10-31', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900027', 'E1207', DATE '2026-11-10', 'Cutting', 7.00, 'Submitted', 4),
       ('WP-900027', 'E1207', DATE '2026-11-15', 'Welding', 7.50, 'Submitted', 6),
       ('WP-900027', 'E1207', DATE '2026-11-19', 'Finishing', 8.00, 'Submitted', 5),
       ('WP-900027', 'E1207', DATE '2026-10-29', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900027', 'E1207', DATE '2026-11-03', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900027', 'E1207', DATE '2026-11-08', 'Welding', 7.00, 'Submitted', 5),
       ('WP-900028', 'E1021', DATE '2026-11-14', 'Engineering', 7.50, 'Draft', NULL::int),
       ('WP-900028', 'E1021', DATE '2026-11-18', 'Engineering', 8.00, 'Submitted', 6),
       ('WP-900028', 'E1021', DATE '2026-10-28', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900028', 'E1021', DATE '2026-11-02', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900028', 'E1021', DATE '2026-11-07', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900028', 'E1021', DATE '2026-11-11', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900028', 'E1021', DATE '2026-11-16', 'Engineering', 8.00, 'Draft', NULL::int),
       ('WP-900028', 'E1099', DATE '2026-11-17', 'Engineering', 6.00, 'Submitted', 6),
       ('WP-900028', 'E1099', DATE '2026-10-27', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900028', 'E1099', DATE '2026-11-01', 'Engineering', 7.00, 'Rejected', 3),
       ('WP-900028', 'E1099', DATE '2026-11-05', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900028', 'E1099', DATE '2026-11-10', 'Engineering', 8.00, 'Submitted', 5),
       ('WP-900028', 'E1099', DATE '2026-11-15', 'Engineering', 6.00, 'Draft', NULL::int),
       ('WP-900028', 'E1099', DATE '2026-11-19', 'Engineering', 6.50, 'Submitted', 6),
       ('WP-900028', 'E1150', DATE '2026-10-26', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900028', 'E1150', DATE '2026-10-31', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900028', 'E1150', DATE '2026-11-04', 'Engineering', 8.00, 'Returned', 2),
       ('WP-900028', 'E1150', DATE '2026-11-09', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900028', 'E1150', DATE '2026-11-14', 'Engineering', 6.50, 'Draft', NULL::int),
       ('WP-900028', 'E1150', DATE '2026-11-18', 'Engineering', 7.00, 'Submitted', 6),
       ('WP-900028', 'E1150', DATE '2026-10-28', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900029', 'E2001', DATE '2026-10-29', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900029', 'E2001', DATE '2026-11-03', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900029', 'E2001', DATE '2026-11-08', 'Cutting', 6.50, 'Submitted', 5),
       ('WP-900029', 'E2001', DATE '2026-11-12', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900029', 'E2001', DATE '2026-11-17', 'Cutting', 7.50, 'Submitted', 6),
       ('WP-900029', 'E2001', DATE '2026-10-27', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900029', 'E2001', DATE '2026-11-01', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900029', 'E1201', DATE '2026-11-02', 'Engineering', 6.50, 'Rejected', 3),
       ('WP-900029', 'E1201', DATE '2026-11-07', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900029', 'E1201', DATE '2026-11-11', 'Engineering', 7.50, 'Submitted', 4),
       ('WP-900029', 'E1201', DATE '2026-11-16', 'Cutting', 8.00, 'Submitted', 6),
       ('WP-900029', 'E1201', DATE '2026-10-26', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900029', 'E1201', DATE '2026-10-31', 'Cutting', 6.50, 'Returned', 2),
       ('WP-900029', 'E1201', DATE '2026-11-04', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900029', 'E1202', DATE '2026-11-05', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900029', 'E1202', DATE '2026-11-10', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900029', 'E1202', DATE '2026-11-15', 'Cutting', 6.00, 'Submitted', 6),
       ('WP-900029', 'E1202', DATE '2026-11-19', 'Engineering', 6.50, 'Submitted', 5),
       ('WP-900029', 'E1202', DATE '2026-10-29', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900029', 'E1202', DATE '2026-11-03', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900029', 'E1202', DATE '2026-11-08', 'Cutting', 8.00, 'Approved', 1),
       ('WP-900029', 'E1203', DATE '2026-11-09', 'Engineering', 6.00, 'Submitted', 4),
       ('WP-900029', 'E1203', DATE '2026-11-14', 'Cutting', 6.50, 'Submitted', 6),
       ('WP-900029', 'E1203', DATE '2026-11-18', 'Engineering', 7.00, 'Submitted', 5),
       ('WP-900029', 'E1203', DATE '2026-10-28', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900029', 'E1203', DATE '2026-11-02', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900029', 'E1203', DATE '2026-11-07', 'Cutting', 6.00, 'Submitted', 5),
       ('WP-900029', 'E1203', DATE '2026-11-11', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900030', 'E1203', DATE '2026-10-27', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900030', 'E1203', DATE '2026-11-01', 'Cutting', 7.50, 'Returned', 2),
       ('WP-900030', 'E1203', DATE '2026-11-05', 'Welding', 8.00, 'Approved', 1),
       ('WP-900030', 'E1203', DATE '2026-11-10', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900030', 'E1204', DATE '2026-10-31', 'Cutting', 6.50, 'Approved', 1),
       ('WP-900030', 'E1204', DATE '2026-11-04', 'Welding', 7.00, 'Approved', 1),
       ('WP-900030', 'E1204', DATE '2026-11-09', 'Engineering', 7.50, 'Submitted', 5),
       ('WP-900030', 'E1204', DATE '2026-11-14', 'Cutting', 8.00, 'Submitted', 5),
       ('WP-900030', 'E1204', DATE '2026-11-18', 'Welding', 6.00, 'Draft', NULL::int),
       ('WP-900031', 'E1206', DATE '2026-11-19', 'Finishing', 6.50, 'Submitted', 6),
       ('WP-900031', 'E1206', DATE '2026-10-29', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900031', 'E1206', DATE '2026-11-03', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900031', 'E1206', DATE '2026-11-08', 'Welding', 8.00, 'Approved', 1),
       ('WP-900031', 'E1206', DATE '2026-11-12', 'Finishing', 6.00, 'Submitted', 4),
       ('WP-900031', 'E1206', DATE '2026-11-17', 'Engineering', 6.50, 'Draft', NULL::int),
       ('WP-900031', 'E1206', DATE '2026-10-27', 'Cutting', 7.00, 'Approved', 1),
       ('WP-900031', 'E1207', DATE '2026-10-28', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900031', 'E1207', DATE '2026-11-02', 'Cutting', 8.00, 'Rejected', 3),
       ('WP-900031', 'E1207', DATE '2026-11-07', 'Welding', 6.00, 'Submitted', 5),
       ('WP-900031', 'E1207', DATE '2026-11-11', 'Finishing', 6.50, 'Approved', 1),
       ('WP-900031', 'E1207', DATE '2026-11-16', 'Engineering', 7.00, 'Draft', NULL::int),
       ('WP-900031', 'E1207', DATE '2026-10-26', 'Cutting', 7.50, 'Approved', 1),
       ('WP-900031', 'E1207', DATE '2026-10-31', 'Welding', 8.00, 'Approved', 1),
       ('WP-900031', 'E1208', DATE '2026-11-01', 'Cutting', 6.00, 'Approved', 1),
       ('WP-900031', 'E1208', DATE '2026-11-05', 'Welding', 6.50, 'Approved', 1),
       ('WP-900031', 'E1208', DATE '2026-11-10', 'Finishing', 7.00, 'Submitted', 4),
       ('WP-900031', 'E1208', DATE '2026-11-15', 'Engineering', 7.50, 'Draft', NULL::int),
       ('WP-900031', 'E1208', DATE '2026-11-19', 'Cutting', 8.00, 'Submitted', 6),
       ('WP-900031', 'E1208', DATE '2026-10-29', 'Welding', 6.00, 'Approved', 1),
       ('WP-900031', 'E1208', DATE '2026-11-03', 'Finishing', 6.50, 'Approved', 1),
       ('WP-900032', 'E1099', DATE '2026-11-01', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900032', 'E1099', DATE '2026-10-27', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900032', 'E1150', DATE '2026-11-04', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900032', 'E1150', DATE '2026-11-09', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900032', 'E1150', DATE '2026-10-26', 'Engineering', 6.50, 'Approved', 1),
       ('WP-900032', 'E1150', DATE '2026-10-31', 'Engineering', 7.00, 'Approved', 1),
       ('WP-900032', 'E2001', DATE '2026-11-08', 'Engineering', 7.50, 'Approved', 1),
       ('WP-900032', 'E2001', DATE '2026-11-12', 'Engineering', 8.00, 'Approved', 1),
       ('WP-900032', 'E2001', DATE '2026-10-29', 'Engineering', 6.00, 'Approved', 1),
       ('WP-900032', 'E2001', DATE '2026-11-03', 'Engineering', 6.50, 'Approved', 1)) v(n, emp, d, ph, h, st, r)
JOIN bpa.workpack w ON w.workpack_number = v.n JOIN bpa.worker k ON k.employee_ref = v.emp JOIN bpa.digital_timesheet t ON t.workpack_id = w.id AND t.worker_id = k.id
LEFT JOIN bpa.hours_submission hs ON hs.workpack_id = w.id AND hs.round_no = v.r
WHERE NOT EXISTS (SELECT 1 FROM bpa.digital_timesheet_line x WHERE x.digital_timesheet_id = t.id AND x.work_date = v.d AND x.phase = v.ph AND x.status = v.st);

-- ---- workpack_progress (approved % rising week by week; previous_pct is the last Locked week's; the open week has the FMS report only)
INSERT INTO bpa.workpack_progress (workpack_id, progress_period_id, reported_pct, approved_pct, previous_pct, rule_result, approved_by, approved_at, created_by, updated_by)
SELECT w.id, p.id, v.rep, v.app, v.prev, v.rule, CASE WHEN v.app IS NULL THEN NULL ELSE 'ppc-team' END, CASE WHEN v.app IS NULL THEN NULL ELSE p.cut_off_at + interval '4 hours' END, 'seed-demo', 'seed-demo'
FROM (VALUES ('WP-900010', DATE '2026-10-29', 21.00, 20.00, 0.00, 'Accepted'), ('WP-900010', DATE '2026-11-05', 41.00, 40.00, 20.00, 'Accepted'), ('WP-900010', DATE '2026-11-12', 61.00, 60.00, 40.00, 'Accepted'), ('WP-900010', DATE '2026-11-19', 75.00, NULL::numeric, 60.00, NULL), ('WP-900011', DATE '2026-10-29', 29.00, 27.00, 0.00, 'Accepted'), ('WP-900011', DATE '2026-11-05', 49.00, 47.00, 27.00, 'Accepted'), ('WP-900011', DATE '2026-11-12', 69.00, 67.00, 47.00, 'Accepted'), ('WP-900011', DATE '2026-11-19', 82.00, NULL::numeric, 67.00, NULL), ('WP-900012', DATE '2026-10-29', 34.00, 34.00, 0.00, 'Accepted'), ('WP-900012', DATE '2026-11-05', 54.00, 54.00, 34.00, 'Accepted'), ('WP-900012', DATE '2026-11-12', 74.00, 74.00, 54.00, 'Accepted'), ('WP-900012', DATE '2026-11-19', 89.00, NULL::numeric, 74.00, NULL), ('WP-900013', DATE '2026-10-29', 12.00, 11.00, 0.00, 'Accepted'), ('WP-900013', DATE '2026-11-05', 32.00, 31.00, 11.00, 'Accepted'), ('WP-900013', DATE '2026-11-12', 52.00, 51.00, 31.00, 'Accepted'), ('WP-900013', DATE '2026-11-19', 66.00, NULL::numeric, 51.00, NULL), ('WP-900014', DATE '2026-10-29', 20.00, 18.00, 0.00, 'Accepted'), ('WP-900014', DATE '2026-11-05', 40.00, 38.00, 18.00, 'Accepted'), ('WP-900014', DATE '2026-11-12', 60.00, 58.00, 38.00, 'Accepted'), ('WP-900014', DATE '2026-11-19', 73.00, NULL::numeric, 58.00, NULL), ('WP-900015', DATE '2026-10-29', 25.00, 25.00, 0.00, 'Accepted'), ('WP-900015', DATE '2026-11-05', 45.00, 45.00, 25.00, 'Accepted'), ('WP-900015', DATE '2026-11-12', 65.00, 65.00, 45.00, 'Accepted'), ('WP-900015', DATE '2026-11-19', 80.00, NULL::numeric, 65.00, NULL), ('WP-900016', DATE '2026-10-29', 33.00, 32.00, 0.00, 'Accepted'), ('WP-900016', DATE '2026-11-05', 53.00, 52.00, 32.00, 'Accepted'), ('WP-900016', DATE '2026-11-12', 73.00, 72.00, 52.00, 'Accepted'), ('WP-900016', DATE '2026-11-19', 87.00, NULL::numeric, 72.00, NULL), ('WP-900017', DATE '2026-10-29', 41.00, 39.00, 0.00, 'Accepted'), ('WP-900017', DATE '2026-11-05', 61.00, 59.00, 39.00, 'Accepted'), ('WP-900017', DATE '2026-11-12', 81.00, 79.00, 59.00, 'Accepted'), ('WP-900017', DATE '2026-11-19', 94.00, NULL::numeric, 79.00, NULL), ('WP-900018', DATE '2026-10-29', 16.00, 16.00, 0.00, 'Accepted'), ('WP-900018', DATE '2026-11-05', 36.00, 36.00, 16.00, 'Accepted'), ('WP-900018', DATE '2026-11-12', 56.00, 56.00, 36.00, 'Accepted'), ('WP-900018', DATE '2026-11-19', 71.00, NULL::numeric, 56.00, NULL), ('WP-900019', DATE '2026-10-29', 24.00, 23.00, 0.00, 'Accepted'), ('WP-900019', DATE '2026-11-05', 44.00, 43.00, 23.00, 'Accepted'), ('WP-900019', DATE '2026-11-12', 64.00, 63.00, 43.00, 'Accepted'), ('WP-900019', DATE '2026-11-19', 78.00, NULL::numeric, 63.00, NULL), ('WP-900020', DATE '2026-10-29', 32.00, 30.00, 0.00, 'Accepted'), ('WP-900020', DATE '2026-11-05', 62.00, 60.00, 30.00, 'Accepted'), ('WP-900020', DATE '2026-11-12', 100.00, 100.00, 60.00, 'Accepted'), ('WP-900021', DATE '2026-10-29', 30.00, 30.00, 0.00, 'Accepted'), ('WP-900021', DATE '2026-11-05', 60.00, 60.00, 30.00, 'Accepted'), ('WP-900021', DATE '2026-11-12', 100.00, 100.00, 60.00, 'Accepted'), ('WP-900022', DATE '2026-10-29', 31.00, 30.00, 0.00, 'Accepted'), ('WP-900022', DATE '2026-11-05', 61.00, 60.00, 30.00, 'Accepted'), ('WP-900022', DATE '2026-11-12', 100.00, 100.00, 60.00, 'Accepted'), ('WP-900027', DATE '2026-10-29', 19.00, 19.00, 0.00, 'Accepted'), ('WP-900027', DATE '2026-11-05', 39.00, 39.00, 19.00, 'Accepted'), ('WP-900027', DATE '2026-11-12', 59.00, 59.00, 39.00, 'Accepted'), ('WP-900027', DATE '2026-11-19', 74.00, NULL::numeric, 59.00, NULL), ('WP-900028', DATE '2026-10-29', 27.00, 26.00, 0.00, 'Accepted'), ('WP-900028', DATE '2026-11-05', 47.00, 46.00, 26.00, 'Accepted'), ('WP-900028', DATE '2026-11-12', 67.00, 66.00, 46.00, 'Accepted'), ('WP-900028', DATE '2026-11-19', 81.00, NULL::numeric, 66.00, NULL), ('WP-900029', DATE '2026-10-29', 35.00, 33.00, 0.00, 'Accepted'), ('WP-900029', DATE '2026-11-05', 55.00, 53.00, 33.00, 'Accepted'), ('WP-900029', DATE '2026-11-12', 75.00, 73.00, 53.00, 'Accepted'), ('WP-900029', DATE '2026-11-19', 88.00, NULL::numeric, 73.00, NULL), ('WP-900030', DATE '2026-10-29', 10.00, 10.00, 0.00, 'Accepted'), ('WP-900030', DATE '2026-11-05', 30.00, 30.00, 10.00, 'Accepted'), ('WP-900030', DATE '2026-11-12', 50.00, 50.00, 30.00, 'Accepted'), ('WP-900030', DATE '2026-11-19', 65.00, NULL::numeric, 50.00, NULL), ('WP-900031', DATE '2026-10-29', 18.00, 17.00, 0.00, 'Accepted'), ('WP-900031', DATE '2026-11-05', 38.00, 37.00, 17.00, 'Accepted'), ('WP-900031', DATE '2026-11-12', 58.00, 57.00, 37.00, 'Accepted'), ('WP-900031', DATE '2026-11-19', 72.00, NULL::numeric, 57.00, NULL), ('WP-900032', DATE '2026-10-29', 32.00, 30.00, 0.00, 'Accepted'), ('WP-900032', DATE '2026-11-05', 62.00, 60.00, 30.00, 'Accepted'), ('WP-900032', DATE '2026-11-12', 100.00, 100.00, 60.00, 'Accepted')) v(n, d, rep, app, prev, rule)
JOIN bpa.workpack w ON w.workpack_number = v.n JOIN bpa.progress_period p ON p.week_ending = v.d ON CONFLICT (workpack_id, progress_period_id) DO NOTHING;

-- ---- activity_progress: computed with the EarnedManhoursService formula, so the stored values are consistent by construction (docs/data-model.md 13.3).
-- Counted Work Packs: Released, In Progress, Completed. A Work Pack's % is this week's approved_pct, else the last Locked week's, else 0; its weight is the sum of its phase manhours.
-- actual_pct = sum(pct x weight) / sum(weight); earned_manhours = sum(pct x weight) x budgeted_units / (sum(weight) x 100), both HALF_UP to 2 dp; NULL earned when budgeted_units is NULL.
INSERT INTO bpa.activity_progress (activity_ref, progress_period_id, actual_pct, budgeted_units, earned_manhours, created_by, updated_by)
WITH wp AS (
    SELECT w.id, w.activity_ref, coalesce((SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), 0) AS weight
    FROM bpa.workpack w WHERE w.workpack_number LIKE 'WP-9%' AND w.status IN ('Released', 'In Progress', 'Completed')),
pct AS (
    SELECT pp.id AS period_id, wp.activity_ref, wp.weight,
           coalesce(cur.approved_pct,
                    (SELECT l.approved_pct FROM bpa.workpack_progress l JOIN bpa.progress_period lp ON lp.id = l.progress_period_id
                      WHERE l.workpack_id = wp.id AND lp.status = 'Locked' AND lp.week_ending < pp.week_ending AND l.approved_pct IS NOT NULL
                      ORDER BY lp.week_ending DESC LIMIT 1), 0) AS pct
    FROM bpa.progress_period pp CROSS JOIN wp
    LEFT JOIN bpa.workpack_progress cur ON cur.workpack_id = wp.id AND cur.progress_period_id = pp.id)
SELECT p.activity_ref, p.period_id,
       CASE WHEN sum(p.weight) = 0 THEN 0.00 ELSE round(sum(p.pct * p.weight) / sum(p.weight), 2) END,
       a.budgeted_units,
       CASE WHEN a.budgeted_units IS NULL THEN NULL WHEN sum(p.weight) = 0 THEN 0.00 ELSE round(sum(p.pct * p.weight) * a.budgeted_units / (sum(p.weight) * 100), 2) END,
       'seed-demo', 'seed-demo'
FROM pct p JOIN bpa.activity a ON a.activity_ref = p.activity_ref GROUP BY p.period_id, p.activity_ref, a.budgeted_units
ON CONFLICT (activity_ref, progress_period_id) DO NOTHING;

-- ---- cost control copies (D365 F&O Cost Control Report; synthetic): forecasts for the other CBS codes (PIP-01 is in the reference seed), actual costs. NO man-hour snapshot and no hours_month_lock row: the nightly month lock job (MonthLockService) writes both together
INSERT INTO bpa.cbs_forecast (cbs_code_ref, current_forecast_mh, revised_budget_cost, created_by, updated_by)
VALUES ('CBS-139-PIP-02', 600.00, 150000.00, 'seed-demo', 'seed-demo'), ('CBS-139-STR-01', 700.00, 175000.00, 'seed-demo', 'seed-demo'), ('CBS-139-STR-02', 500.00, 125000.00, 'seed-demo', 'seed-demo'), ('CBS-139-MEC-01', 900.00, 230000.00, 'seed-demo', 'seed-demo')
ON CONFLICT (cbs_code_ref) DO NOTHING;
INSERT INTO bpa.cbs_actual_cost (cbs_code_ref, period_month, actual_cost, created_by, updated_by)
VALUES ('CBS-139-PIP-01', DATE '2026-10-01', 60000.00, 'seed-demo', 'seed-demo'), ('CBS-139-PIP-02', DATE '2026-10-01', 40000.00, 'seed-demo', 'seed-demo'), ('CBS-139-PIP-02', DATE '2026-11-01', 52000.00, 'seed-demo', 'seed-demo'),
       ('CBS-139-STR-01', DATE '2026-10-01', 38000.00, 'seed-demo', 'seed-demo'), ('CBS-139-STR-01', DATE '2026-11-01', 61000.00, 'seed-demo', 'seed-demo'), ('CBS-139-STR-02', DATE '2026-11-01', 33000.00, 'seed-demo', 'seed-demo'),
       ('CBS-139-MEC-01', DATE '2026-11-01', 90000.00, 'seed-demo', 'seed-demo')
ON CONFLICT (cbs_code_ref, period_month) DO NOTHING;


