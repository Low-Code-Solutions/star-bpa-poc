-- V10__dashboard_sources.sql (BPA-139, S1 of BPA-138; ADR 0010; docs/data-model.md section 13.8).
-- V1 to V9 are frozen, so the change is a new file. Three tables the dashboard reads need and no existing table holds. Each is a SEEDED COPY of a real system (the source is in
-- COMMENT ON TABLE, 09 S17) and each is an ASSUMPTION of the BPA-138 plan (questions 6 to 8, decided by Ahsan on 2 Dec 2026; Khitaba and Faraz to confirm). Nothing is computed here:
--   * project_info: the project's name, stage and health as STORED TEXT. The health is never computed by the POC (no rule is invented).
--   * activity_plan_week: the hours P6 plans IN each week (weeks end on a Thursday). The dashboard sums them up to the end of its range. The application derives no spread from the
--     baseline dates; a PMS upload fills the table later.
--   * yard: the supervisor of a yard (worker.work_location). The time sheet's Yard Supervisor is the supervisor of its Worker's yard.
-- Audit columns on every table (docs/04); no change to an existing table; no trigger.
CREATE TABLE bpa.project_info (
    id          uuid        NOT NULL DEFAULT gen_random_uuid(),
    project_ref text        NOT NULL,
    name        text        NOT NULL,
    stage       text        NOT NULL,
    health      text        NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  text        NOT NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  text        NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (project_ref),
    FOREIGN KEY (project_ref) REFERENCES bpa.project_job_code (project_ref) ON DELETE NO ACTION
);
COMMENT ON TABLE bpa.project_info IS 'D365 F&O Project Management';
COMMENT ON COLUMN bpa.project_info.stage IS 'Stored text from the source, no CHECK (ASSUMPTION)';
COMMENT ON COLUMN bpa.project_info.health IS 'Stored text from the source, never computed by the POC (ASSUMPTION)';

CREATE TABLE bpa.activity_plan_week (
    id            uuid          NOT NULL DEFAULT gen_random_uuid(),
    activity_ref  text          NOT NULL,
    week_ending   date          NOT NULL,
    planned_hours numeric(9,2)  NOT NULL,
    created_at    timestamptz   NOT NULL DEFAULT now(),
    created_by    text          NOT NULL,
    updated_at    timestamptz   NOT NULL DEFAULT now(),
    updated_by    text          NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (activity_ref, week_ending),
    FOREIGN KEY (activity_ref) REFERENCES bpa.activity (activity_ref) ON DELETE NO ACTION,
    CHECK (planned_hours >= 0)
);
COMMENT ON TABLE bpa.activity_plan_week IS 'P6 via D365 PMS';
COMMENT ON COLUMN bpa.activity_plan_week.planned_hours IS 'Hours planned in the week ending week_ending (a Thursday), not cumulative (ASSUMPTION)';

CREATE TABLE bpa.yard (
    id                      uuid        NOT NULL DEFAULT gen_random_uuid(),
    work_location           text        NOT NULL,
    supervisor_employee_ref text        NOT NULL,
    supervisor_name         text        NOT NULL,
    created_at              timestamptz NOT NULL DEFAULT now(),
    created_by              text        NOT NULL,
    updated_at              timestamptz NOT NULL DEFAULT now(),
    updated_by              text        NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (work_location)
);
COMMENT ON TABLE bpa.yard IS 'myPeople';
COMMENT ON COLUMN bpa.yard.work_location IS 'Matches worker.work_location (myPeople)';
COMMENT ON COLUMN bpa.yard.supervisor_employee_ref IS 'ASSUMPTION: myPeople holds the supervisor of a yard; FMS is the other candidate';
