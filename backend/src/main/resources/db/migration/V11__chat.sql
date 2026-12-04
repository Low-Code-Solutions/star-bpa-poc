-- V11__chat.sql (BPA-147, checkpoint 1; ADR 0010; docs/data-model.md section 14).
-- V1 to V10 are frozen, so the change is a new file (origin/main ended at V10 when this was written). Chat between portal users: one thread per Work Pack and one thread per pair of
-- users, the messages in them, and each user's read marker. Built on the decision of the Build Lead (Ahsan, 4 Dec 2026) without the Product Owner's approval; the limits are ASSUMPTIONs.
-- Why POC database (S17): no STAR system holds chat between portal users, so these tables are POC workflow data and are discarded at the end of the POC. The user is the Camunda identity
-- (app_user.username, the S22 persona sync); the Work Pack is the POC's own table. The bell's seen-marker (bell_state) comes with checkpoint 2, in its own migration.
-- Audit columns on every table (docs/04); every foreign key is ON DELETE NO ACTION; no trigger.

CREATE TABLE bpa.chat_thread (
    id          uuid        NOT NULL DEFAULT gen_random_uuid(),
    kind        text        NOT NULL,
    workpack_id uuid,
    user_a      text,
    user_b      text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  text        NOT NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  text        NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (workpack_id) REFERENCES bpa.workpack (id) ON DELETE NO ACTION,
    FOREIGN KEY (user_a) REFERENCES bpa.app_user (username) ON DELETE NO ACTION,
    FOREIGN KEY (user_b) REFERENCES bpa.app_user (username) ON DELETE NO ACTION,
    CHECK (kind IN ('WorkPack', 'Direct')),
    -- a Work Pack thread has the Work Pack and no users; a direct thread has two users in byte order (so A to B and B to A are one thread) and no Work Pack
    CONSTRAINT chat_thread_shape CHECK (
        (kind = 'WorkPack' AND workpack_id IS NOT NULL AND user_a IS NULL AND user_b IS NULL)
        OR (kind = 'Direct' AND workpack_id IS NULL AND user_a IS NOT NULL AND user_b IS NOT NULL AND user_a COLLATE "C" < user_b COLLATE "C"))
);
CREATE UNIQUE INDEX chat_thread_one_per_workpack ON bpa.chat_thread (workpack_id) WHERE kind = 'WorkPack';
CREATE UNIQUE INDEX chat_thread_one_per_pair ON bpa.chat_thread (user_a, user_b) WHERE kind = 'Direct';
COMMENT ON TABLE bpa.chat_thread IS 'POC database';
COMMENT ON COLUMN bpa.chat_thread.workpack_id IS 'POC database (Work Pack), WorkPack threads only';
COMMENT ON COLUMN bpa.chat_thread.user_a IS 'Camunda identity (app_user.username), Direct threads only: the smaller of the two names in byte order';
COMMENT ON COLUMN bpa.chat_thread.user_b IS 'Camunda identity (app_user.username), Direct threads only: the larger of the two names in byte order';

CREATE TABLE bpa.chat_message (
    id              uuid        NOT NULL DEFAULT gen_random_uuid(),
    seq             bigint      GENERATED ALWAYS AS IDENTITY,
    thread_id       uuid        NOT NULL,
    sender_username text        NOT NULL,
    body            text        NOT NULL,
    client_ref      uuid,
    sent_at         timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      text        NOT NULL,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    updated_by      text        NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (seq),
    FOREIGN KEY (thread_id) REFERENCES bpa.chat_thread (id) ON DELETE NO ACTION,
    FOREIGN KEY (sender_username) REFERENCES bpa.app_user (username) ON DELETE NO ACTION,
    -- 1 to 2000 characters (Postgres counts characters, not bytes), at least one non-blank character, no control character (including C1) except tab, line feed and carriage return (ASSUMPTION, plan BPA-147)
    CONSTRAINT chat_message_body CHECK (char_length(body) BETWEEN 1 AND 2000 AND body ~ '\S' AND body !~ E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F-\\x9F]')
);
CREATE INDEX chat_message_thread_seq ON bpa.chat_message (thread_id, seq);
-- a send is idempotent per sender and client_ref (S7): a retry after a dropped answer must not post twice
CREATE UNIQUE INDEX chat_message_client_ref ON bpa.chat_message (sender_username, client_ref) WHERE client_ref IS NOT NULL;
COMMENT ON TABLE bpa.chat_message IS 'POC database';
COMMENT ON COLUMN bpa.chat_message.seq IS 'POC database: one global order of messages; the id of an event on the live stream (checkpoint 2)';
COMMENT ON COLUMN bpa.chat_message.sender_username IS 'Camunda identity (app_user.username)';
COMMENT ON COLUMN bpa.chat_message.body IS 'POC database: plain text, stored and shown verbatim, never as HTML; at most 2000 characters (ASSUMPTION)';
COMMENT ON COLUMN bpa.chat_message.client_ref IS 'POC database: the sender''s own id for the message, for an idempotent send';

CREATE TABLE bpa.chat_read_marker (
    thread_id     uuid        NOT NULL,
    username      text        NOT NULL,
    last_read_seq bigint      NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    text        NOT NULL,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    text        NOT NULL,
    PRIMARY KEY (thread_id, username),
    FOREIGN KEY (thread_id) REFERENCES bpa.chat_thread (id) ON DELETE NO ACTION,
    FOREIGN KEY (username) REFERENCES bpa.app_user (username) ON DELETE NO ACTION,
    CHECK (last_read_seq >= 0)
);
COMMENT ON TABLE bpa.chat_read_marker IS 'POC database';
COMMENT ON COLUMN bpa.chat_read_marker.username IS 'Camunda identity (app_user.username)';
COMMENT ON COLUMN bpa.chat_read_marker.last_read_seq IS 'POC database: the user has read the thread up to this chat_message.seq; it only ever grows';
