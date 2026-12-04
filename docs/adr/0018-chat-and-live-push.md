# 0018 Chat and live push

- Status: Accepted by the Build Lead; **not approved by the Product Owner** (see below)
- Date: 2026-12-04
- Deciders: Ahsan (Build Lead), in the session of 4 Dec 2026
- Jira: BPA-147 (Story, epic BPA-124); plan `intent/BPA-124-portal-ui-and-navigation/plans/BPA-147.md`
- 09 rows: none (09 has no row for chat or push); builds on S2, S5, S14, S16, S20; touches ADR 0005 (leadership) and ADR 0012 (notices)

**Status of this record.** Chat and a notification bell are in neither the in-scope nor the out-of-scope list of
`docs/00-context.md` (the chosen slice is Work Pack Assignment). The Build Lead added them to the POC on 4 Dec 2026.
Faraz (Product Owner) has not approved the Story and Khitaba (BA) has not confirmed the SORs, the access rules or any
text. Every limit, text and rule below that no source states is an **ASSUMPTION** (plan sections 4 and 11 to 16).

## Context

Portal users hand work to each other through Camunda user tasks, but they have no way to talk about a Work Pack, and
nothing tells them a task has arrived for their group until they open My tasks. The Build Lead asked for chat between
personas, a notification bell for new tasks and new messages, and live updates. The prototype (`docs/ui-prototype/`)
has a bell and a dot but no chat screen and no panel.

## Options considered

**Live push.** (1) Poll from the browser: one task search per group and one variable search per task on every poll, per
open browser. (2) WebSocket: a new protocol, a new handshake with the session cookie, a bidirectional channel the
feature does not need. (3) **Server-sent events**: one-way, same origin so the session cookie goes with it,
`EventSource` reconnects on its own, an `SseEmitter` holds no thread per stream. Chosen.

**How the backend learns that a task was created for a group.** (1) A job worker or user-task listener: both live in
the BPMN, so 14 user tasks in three models would change and running instances would not get it. (2) Exporter,
Elasticsearch, Optimize: not available (secondary storage is RDBMS, no exporter configured). (3) Read Camunda's own
tables: couples the app to Camunda internals. (4) **A poller** (`TaskWatcher`, every 2 s, one `POST /v2/user-tasks/search`
per group that has an open stream, diffed by task key): uses only a call BPA-25 proved; no BPMN change. Chosen.

**Chat scope.** Work Pack threads only, direct messages only, or both. **Both** (Build Lead).

## Decision

- **Chat** is Work Pack threads and direct messages. A Work Pack thread is read and written by a user who passes
  `ProjectScope` for the Work Pack's project (BPA-77); any two portal users may message each other. Text only: 1 to
  2000 characters (code points), no HTML, no markdown, no attachments, no edit, no delete, 30 messages a minute per user
  (429). A send carries a `clientRef`, so a retry stores nothing twice (S7). `@Persona Name` is plain text; the portal
  offers a picker and highlights it, and **nobody is notified by a mention** (ASSUMPTION).
- **Data** (data model v0.9, section 14; SOR matrix): `chat_thread`, `chat_message`, `chat_read_marker` (V11) and
  `bell_state` (V12), all **POC database** (no STAR system holds chat or what a user has seen), discarded at the end of
  the POC. One `audit_log` row per business column of a message; **the text is not copied into the audit log**.
- **The bell** counts new tasks (open tasks of the user's groups, of the elements the portal serves, created strictly
  after the user's "tasks seen" moment) plus unread chat messages (by others, from the user's first bell use). The
  drawing-revised notices of ADR 0012 stay where they are and are **not** on the bell.
- **The stream** is `GET /api/v1/me/stream` (`text/event-stream`), events `chat-message` and `task-created`, a 20 s
  heartbeat comment, **ended by the server after 5 minutes**, at most 3 per user. Events are not replayed: after a
  reconnect the client reads the bell and the open thread again. Delivery of a Work Pack message is filtered by
  `ProjectScope`, **after the transaction commits**.
- **Session.** An open stream does not refresh the 30-minute idle session (measured at CP0: writes to a response do not
  touch the session). The 5-minute end makes the browser reconnect; a reconnect with a dead session answers 401, and a
  browser's `EventSource` does not retry after a non-200, so the portal asks `GET /api/v1/me` and shows the login on 401.
- **nginx.** A dedicated `location = /api/v1/me/stream` (`proxy_buffering off`, `proxy_read_timeout 1h`). Measured at
  CP0: through the repo's old configuration a silent stream was cut at 60 s; `text/event-stream` is let through
  unbuffered, anything else is held.
- **Leadership.** A user whose only group is `leadership` has no bell and no chat: `LeadershipScopeFilter` answers 403
  (ADR 0005, allow-list, unchanged). The leadership persona is left out of the people list and cannot be messaged or
  tagged (ASSUMPTION: its username is its group, 09 S22).
- **Portal.** One `StreamProvider` in the layout; the bell in the top bar; a Chat tab on the Work Pack detail; a
  Messages page (`/messages`, `/messages/direct/<user>`, `/messages/workpacks/<number>`) with a menu item and an
  unread badge. Code in `frontend/src/features/chat` and `frontend/src/features/live`.

## Consequences

- A single backend instance is assumed: the stream registry is in memory, so a restart drops streams and clients
  reconnect (they read again). Scaling out needs a shared broker; not needed for the POC.
- A task reaches the bell about 3 s after it is created at worst (search lag 0.8 s median, 1.1 s worst, plus the 2 s
  poll); the poll interval is an ASSUMPTION (plan question Q9).
- The poller runs one search per group with an open stream every 2 s. Fine for twelve personas; a real deployment would
  use an exporter or a task event.
- The Story is about 29 points against a Definition of Ready limit of 8 and is outside the chosen slice; both are
  recorded in the plan (C-1, C-2) and need Faraz's decision.
- BPA-132 (bell, Notifications page, mark read) overlaps and is still parked; the prototype's Notifications page
  (drawing notices) is not built.

## Notes on other records

- ADR 0005: unchanged; the leadership rule above uses its allow-list. ADR 0012: unchanged; the notices are not on the
  bell. `docs/ui-screen-map.md` section 11.2 says the bell and the Messages page exist from BPA-147.
