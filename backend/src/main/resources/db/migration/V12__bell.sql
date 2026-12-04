-- V12__bell.sql (BPA-147, checkpoint 2; ADR 0010; docs/data-model.md section 14.5).
-- V1 to V11 are frozen, so the change is a new file. The notification bell: what each user has already SEEN. Built on the decision of the Build Lead (Ahsan, 4 Dec 2026) without the Product
-- Owner's approval; the baseline rule is an ASSUMPTION of the plan.
-- Why POC database (S17): no STAR system holds what a portal user has seen on the bell; POC workflow data, discarded at the end of the POC. The user is the Camunda identity (app_user.username).
--   * baseline_at: the user's first bell use. A chat message sent before it, and a task created before it, is not "new" for that user.
--   * tasks_seen_at: new tasks are the open tasks of the user's groups created AFTER this moment (strictly); opening My tasks or "Mark all as read" moves it to now.
-- Audit columns (docs/04); the foreign key is ON DELETE NO ACTION; no trigger. Unread chat is kept by chat_read_marker (V11), not here.
CREATE TABLE bpa.bell_state (
    username      text        NOT NULL,
    baseline_at   timestamptz NOT NULL,
    tasks_seen_at timestamptz NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    text        NOT NULL,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    text        NOT NULL,
    PRIMARY KEY (username),
    FOREIGN KEY (username) REFERENCES bpa.app_user (username) ON DELETE NO ACTION
);
COMMENT ON TABLE bpa.bell_state IS 'POC database';
COMMENT ON COLUMN bpa.bell_state.username IS 'Camunda identity (app_user.username)';
COMMENT ON COLUMN bpa.bell_state.baseline_at IS 'POC database: the first bell use of the user; older tasks and messages are not new';
COMMENT ON COLUMN bpa.bell_state.tasks_seen_at IS 'POC database: tasks created after this moment are new (strictly after)';
