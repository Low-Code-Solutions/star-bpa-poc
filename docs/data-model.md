# Data model: STAR BPA POC

Status: **v0.7, approved 11 Nov 2026 (SORs: Khitaba for the PO; DDL: Ahsan), merged by BPA-48: Epic 2 tables in §13, delivered as V2.** Earlier: **v0.6, 2 Nov 2026: `user_role_scope` removed (PO decision 2 Nov 2026, BPA-44; V1 edited in PR #19).** Earlier: **v0.5, approved 29 Oct 2026; delivered as V1 under BPA-42.** Approval review of v0.4 done; every finding decided (Khitaba; Ahsan/Usama; Faraz as PO and Architect). Prepared by Claude (BA/solution designer) under Jira BPA-40. Formal approval for V1 generation: see §9.
Repo path when committed: `docs/data-model.md`. Schema: `bpa` (04-conventions).
Approval chain (09 §4 item 3): Claude drafts → **Khitaba checks SORs** → **Faraz and Ahsan/Usama approve** → **Usama generates `V1__baseline_schema.sql` and `R__seed_reference_data.sql`** (09 S17).

This is the **single** domain data model for the POC (09 S16). It is not per epic and not per story. Stories' SOR Notes reference it; Flyway only delivers it. An enterprise canonical model was considered and set aside by the PO on 28 Oct 2026; this model stays scoped to the POC (S16).

Sources, in the authority order set by D57:
1. Jira stories BPA-6 to BPA-16, BPA-22, BPA-23, BPA-26 — SOR Notes and acceptance criteria (re-read 28 Oct 2026 after the 07:34–07:37 UTC updates; re-checked 29 Oct after the approval-review edits to BPA-6, 12, 15, 16).
2. Knowledge files `03-sor-matrix.md`, `04-conventions.md`, `00-context.md`.
3. `claude/06-epic1-decisions-draft.md` (C, D1–D74), `claude/09-architecture-decisions-2026-10-27.md` (S/G/L), and the PO decisions P1–P4 of 28 Oct recorded in §0.

**Nothing here is a new business rule.** Every column, type and constraint is traced to a story or a numbered decision. Where a story left something unstated it is marked **(A)** for ASSUMPTION, or raised in §9.

---

## 0. Change log

### v0.9 (4 Dec 2026, BPA-147 checkpoints 1 and 2; **built on the decision of the Build Lead (Ahsan, 4 Dec 2026) without the Product Owner's approval**)

Three tables for chat between portal users, delivered as `V11__chat.sql` (§14): `chat_thread`, `chat_message`, `chat_read_marker`. All POC database (no STAR system holds chat; reason in §14.1). The bell's seen-marker `bell_state` follows in checkpoint 2 as `V12__bell.sql` (§14.5). Every limit is an ASSUMPTION of the plan (`intent/BPA-124-portal-ui-and-navigation/plans/BPA-147.md`); Khitaba and Faraz to confirm.

### v0.8 (2 Dec 2026, BPA-138 / BPA-139)

Three tables for the live dashboard, delivered as `V10__dashboard_sources.sql` (§13.8): `project_info`, `activity_plan_week`, `yard`. Each is a seeded copy labelled with its source system (ASSUMPTIONS decided by Ahsan, 2 Dec 2026; Khitaba and Faraz to confirm). **Position is `worker.role`, not `designation`** (the seed and the templates show the trade, "Welder"; `designation` holds the grade): §13.1A corrected. No change to an existing table. A demo seed (`backend/src/main/resources/db/demo`, profiles `local` and `showcase` only) fills the POC-owned tables with synthetic rows (Work Packs WP-900001 to WP-900032).

### v0.7 (13 Nov 2026, Epic 2; Jira BPA-48)

The v0.7 delta rev. 2 (SORs approved by Khitaba for the PO and DDL approved by Ahsan, 11 Nov 2026) is merged as §13 and delivered as `V2__epic2_timesheet_to_progress.sql`. V1 is frozen because the QA dev server already runs it (Q-DM21).

| Change | Where |
| --- | --- |
| 20 new tables: Hours (5), Progress (8), cost reference copies (3), `variance_alert`, `cbs_review`, `user_project`, `worker_leave`; 30 → 50 tables | §2, §13 |
| `worker` gets `employee_id` (NOT NULL, UNIQUE, backfilled as `'EMP-' \|\| employee_ref`) and five more HR fields from FRD-5-2 §5.2.6.2 | §13.1A |
| `digital_timesheet_line` gets status, submission, file and FMS-export links, remarks; `hours >= 0`; one line per Worker, date and phase, ignoring Rejected lines | §13.1 |
| Seed: activity A-2301, `cbs_forecast`, `cbs_actual_cost`, `cbs_block`, `worker_leave`, the six Worker HR fields | §13.6, §11 |
| Test users: eleven personas; project scope returns as `user_project` (project only) | §13.7, ADR 0005 |
| Parked, not in V2: `hours_approval`, `hours_submission.approval_route`, `cbs_reopen_request` | §13 |
| Q-DM16 to Q-DM24 decided; Q-DM25 and Q-DM26 applied by BPA-48, to be confirmed in its PR | §13.Q |

### v0.6 (2 Nov 2026, PO decision; Jira BPA-44)

The POC uses only the seven personas, one login each, username equal to the Camunda group ID; access is by group only (decided by the PO; approved by Ahsan on behalf of Faraz). Delivered in PR #19, which edited V1 because no shared or showcase environment existed (09 L5).

| Change | Where |
| --- | --- |
| `user_role_scope` removed; domain F holds `app_user` only; 31 → 30 tables | §2, §2.4, §5.11, §7.1, §7.2 |
| Test fixtures write `app_user` only; BPA-16's users are `workpack-owner` and `project-engineer` | §5.10 |
| PRJ-139 and PRJ-140 stay as reference data; no scope FK depends on them | §11 |
| Departments are no longer used for access checks | §3.5 |

### v0.5 (29 Oct 2026, approval review; Jira BPA-40)

Two fresh-context reviewers checked v0.4 against all 14 stories, 03, 04, 09 and the ADRs. Decisions: Khitaba (SOR labels and business wording, approved by the PO), Ahsan (B1), Usama (the rest of the DDL and runtime items, plus N1–N4), Faraz as PO and Architect (C1–C5). Record: Claude Project `audits/data-model-v0.4-approval-2026-10-29.md`; 06 D73, D74.

| ID | Change | Where |
| --- | --- | --- |
| B1, C1 | `assignment_file_row.wp_outcome` holds the Work Pack-level "Replacement not applied"; `outcome` may be NULL only when `wp_outcome` is set (ASSUMPTION: valid rows of a Work Pack not applied keep `outcome` NULL) | §5.2, §7.3 |
| B2, B3, C2 | The sentence "G10's message ID still prevents a double publish" is removed (false at TTL 0). New table `published_message`: the duplicate guard is committed database state. A failed or uncorrelated publish deletes its claim. At-most-once publish is accepted; a transactional outbox is the production answer | §5.1, §5.12, §8 |
| B4, C3 | Upload uses Camunda's synchronous correlate call. Replacement: compare-and-set `Assigned → Replacing`, commit, correlate; revert with "Replacement already in progress" when no instance starts. D61 and the BPMN are unchanged | §8 |
| D73 (B11) | Duplicate check per `(sha256, workpackNumber)`; new row outcome "Already processed in an earlier upload"; "File already processed" only when every Work Pack in the file was published before | §5.1, §7.3, §8 |
| N1, D74 | `UNIQUE (workpack_id, phase, material_ref)`; worker message "Material <material_ref> is listed twice for phase <phase>"; **amends Q-DM4** (accepted by the PO) | §4.3, §9 |
| A4 | `workpack_material` rows matched on update by `id` carried in task variables | §4.3 |
| A1, B12, A14, N3, N4 | DB defaults and FK delete rule; `bpa-service` when no user is in context; Camunda usernames without `_ref`; deliberate snapshots and candidate keys documented | §1.1, §1.2 |
| A9, A11, A12 | One SOR label per system; per-column labels kept (row-level reason stays); look-ahead label explained | §1.3, §3–§7 |
| B5, B6, B15 | Partial unique index for synthetic rows; writer named for every outcome; `worker_name` in the result | §5.2, §7.3 |
| B7 | Test fixtures write `app_user` and `user_role_scope`; L2's "only writer" applies at runtime | §5.10, §5.11 |
| A2, A3, A5, A8, A10, A13, A15, B10, B13, B14 | Sequence named; audit-log rules; duplicate-phase check order; seed upsert; ERD; stale lines and citations | various |
| A6, A7, B8 | Tests own scenario data; the seed holds the named reference rows | §11 |
| N2 / C5 | `worker_assignment_history.source_file` **kept** (BPA-13 asserts it); documented as a snapshot (N3) | §5.4 |

### v0.4 (28 Oct 2026, PO call)

Decided by Faraz with Khitaba and Ahsan/Usama on the call; recorded in 06 as D70–D72.

| Item | Decision |
| --- | --- |
| Q-DM1, Q-DM6, Q-DM9 | Accepted as proposed (Ahsan/Usama): `text` + `CHECK`; deferred composite FK; audit-column types with `'seed'` / `'system'`. |
| Q-DM2 | Accepted as drafted (Khitaba): `department.name`, `material.description`, `drawing.title` NOT NULL; `department_ref` seeded with the readable value used in stories. |
| Q-DM5, Q-DM8, Q-DM11 | Accepted as proposed. |
| Q-DM13 (D71) | `Replacement not applied: file has rejected rows` is judged **per Work Pack**: a row outcome on that Work Pack's rows; other Work Packs in the file are unaffected. |
| Q-DM14 (D70, amends G10) | No unique constraint on `assignment_file.sha256` (indexed only). An upload is a duplicate — `File already processed` — only when an earlier upload with the same `sha256` published at least one message. Every upload gets its own `assignment_file` row. A file whose rows were routed has `outcome` NULL; its rows carry the outcomes. *(v0.5: amended per Work Pack by D73; the message-ID sentence that stood here was removed, B2.)* |
| Q-DM15 (D72) | A Worker removed by one replacement and re-added by a later one: the existing journal line is reopened (`Open`, new hours) and the time sheet reset to `Draft`, instead of inserting new rows. |

### v0.3 (28 Oct 2026)

**PO decisions taken by Faraz, 28 Oct 2026** (to be copied into 06 as D66–D69):

| # | Decision | Effect here |
| --- | --- | --- |
| **P1** | WBS: D365 F&O is the target-state holder of the WBS. It is designed to source WBS data from FMS, and an integration from D365 F&O back to FMS carries any updates. | `wbs_ref` keeps the label **D365 F&O Project Management** (C8c unchanged). The FMS → D365 feed and the D365 → FMS update flow are recorded as integration notes (§3.2). Shape unchanged. *Reading confirmed by the PO, 28 Oct.* |
| **P2** | Upload while `assignment_state = Replacing` → **"Replacement already in progress"** (BPA-13 wording). Upload while `Assigning` → "Assignment still in progress; try again later" (unchanged). | Closes Q-DM12. Both strings are **row** outcomes (§7.3). BPA-12 outline row and the D61 text in 06 to be corrected (§10.2). |
| **P3** | The superseded revision shown in the BPA-16 email travels as the process variable `supersededRevision` from the `DrawingRevised` message to `SendTask_NotifyRecipients`. **Not stored.** | Closes Q-DM7. No column added to `drawing_revision`. |
| **P4** | Drop `workpack.created_by`; the audit column `created_by` holds the same Camunda username. | Closes Q-DM3. BPA-6 SOR Notes to be amended (§10.2). |

**Defects fixed (no rule change):**

| # | Defect in v0.2 | Fix |
| --- | --- | --- |
| F1 | `assignment_file_row.row_number` NOT NULL made BPA-13 scenario 2 untestable: the result must show E1099 "Hours loaded; not removed", but E1099 is **not a row in the file**, and the result is rebuilt only from `assignment_file_row` (D49). | `row_number` nullable; `replace-worker-assignment` writes one **synthetic row** (row_number NULL) per removed Worker kept because hours are loaded. §5.2. **(A)** |
| ~~F2~~ | *Withdrawn after QA.* The draft "fixed" §3.8's rule "latest revision not Superseded" as unsourced. It is sourced: BPA-8 SOR Notes define `drawingApproved` on "the latest revision (by registered_at) that is not Superseded". | v0.2 text restored; both definitions now cited separately (§3.8). |
| F3 | `worker_assignment_history.worker_assignment_id` FK with `ON DELETE SET NULL` (Q-DM10) — loses the identifier the history exists to keep. | Plain `uuid NOT NULL`, **no FK**: a historical identifier, the same pattern as `audit_log.record_id`. Closes Q-DM10. Deleting a removed Worker's `worker_assignment` row is itself **(A)** — BPA-13 says only "no longer assigned" — and re-adding that Worker later is Q-DM15. |
| F4 | Q-DM2 called `department`, `material`, `drawing` "required by stories but defined by none". | They are also required by **locked decision S20** (reference lists `GET departments`, `drawings`, `materials`) and named in BPA-6 / BPA-16 backgrounds. Tables are now sourced; only their non-key columns stay **(A)**. |
| F5 | `cbs_activity` grain unstated (Q-DM4). | BPA-15 derives **one** `cbs_code_ref` per time sheet from the activity, which only works if an activity has at most one CBS code. `UNIQUE(activity_ref)` added, marked derived **(A)**. |
| F6 | `remarks varchar(250)` vs BPA-22 "`remarks text` max 250". | `text` + `CHECK (char_length(remarks) <= 250)`, consistent with Q-DM1. |
| F7 | §1.3 did not say what SOR a `uuid` foreign key carries; v0.2 labelled `worker_id` myPeople but `workpack_id` POC database without a rule. | Rule made explicit (§1.3): a uuid FK carries the SOR of the entity it identifies — as BPA-14, BPA-15 and BPA-22 state for `worker_id`. No label changed. |
| F8 | Wrong cross-references: §1.2 pointed to `audit_log` at §6.3 (it is §6.1); §1.4 put open questions in §8 (they are §9); §8 pointed to "§9" for the BPA-15 issue (it is §10.2); §10.3 said "(A)" columns are collected in §11 (§11 is seed sizing). | Corrected. |
| F9 | `assignment_file` SOR reason cited "D33 rule 12", which 06 retires (D58 keep-list and the 06 "Superseded" paragraph) while BPA-12 still cites it. | Reason now cites D49, D58 and BPA-12. Contradiction logged in §10.1. |
| F10 | §4.4 put the lead-time rule on `planned_start_date` only. BPA-11's outline rejects **planned end** 27 Oct with "Date cannot be earlier than 28 Oct 2026". | Both planned dates worker-checked against today + lead time (§4.4). |
| F11 | `audit_log` old/new value format unstated; a plain cast of `numeric(7,2)` gives `250.00`, BPA-23 asserts `250`. | Canonical text format defined (§6.1). |
| F12 | History idempotency key used `source_file` (a file name, not unique), so a second replacement under the same name would lose rows. | `assignment_file_id` added to `worker_assignment_history`; key uses it (§5.4). |
| F13 | Composite FK (Q-DM6) would break BPA-23 corrections done by delete-and-insert, and delete-and-insert would also break the BPA-23 audit row. | Phases and materials updated in place; FK `DEFERRABLE INITIALLY DEFERRED` (§4.2, §4.3). |
| F14 | `lookahead_item` had no key though BPA-11 reads "the Look-Ahead row" for a drawing. | `UNIQUE(design_dwg_ref)` **(A)** (§3.11). |
| F15 | `text` `_ref` FKs labelled inconsistently (`lookahead_item.design_dwg_ref` PCON vs `cutting_sheet.drawing_ref` Document Control); §7.2 omitted `app_user`. | §1.3 rule extended to `_ref` FKs; relabelled; §7.2 corrected. |
| F16 | `decline_reason` CHECK accepted an empty or blank string. | `btrim(decline_reason) <> ''` (§4.6). |
| F17 | ERD cardinalities inconsistent (header `o|` vs `||`; file → rows `|{` though a file may have no rows). | Aligned. |

**Found by the v0.3 QA pass, raised rather than fixed** (they need a rule): Q-DM14 (duplicate-file rule vs "resend the file"), Q-DM15 (re-adding a removed Worker), and the file success outcome (in Q-DM14).

**Recommendations applied as PROPOSED** (the approver named in §9 confirms in the approval chain; nothing below is a business rule): Q-DM1 `text` + `CHECK`; Q-DM5 inactive worker is a no-op; Q-DM6 composite FK; Q-DM8 no FK; Q-DM9 audit types and `'seed'`; Q-DM11 `app_user` outside `audit_log`.

### v0.2 (28 Oct 2026)
Sceptical QA pass against the Jira stories and the decision logs; 17 defects in v0.1 fixed or raised.

---

## 1. How to read this document

### 1.1 Conventions applied (04-conventions)

| Rule | Applied as |
| --- | --- |
| Schema | `bpa` |
| Table names | snake_case, singular |
| Primary key | `id uuid` — **one exception**, `app_user`, keyed by `username` (D63) |
| Columns holding another system's identifier | end in `_ref`, hold that system's ID as text |
| Audit columns on every table | `created_at`, `created_by`, `updated_at`, `updated_by` |
| Timestamps | `timestamptz`, stored UTC (09 S9) |
| Business dates | `date`, evaluated in **Asia/Riyadh** by the application clock, never by the database (09 S9, D28) |
| Enumerations | `text` + `CHECK (col IN (…))` (Q-DM1, decided 28 Oct) |
| Defaults (A1) | `id uuid DEFAULT gen_random_uuid()`; `created_at`, `updated_at` `DEFAULT now()` |
| Foreign keys (A1) | every FK `ON DELETE NO ACTION` (rows are deleted explicitly by the worker that owns them) |
| Camunda usernames (A14) | `scheduled_by`, `signed_off_by`, `uploaded_by`, `recipient_username`, `username`, `created_by`, `updated_by` hold Camunda usernames and carry **no** `_ref` suffix, as the stories name them; recorded for 04-conventions under L16 |

**Candidate keys (N4).** Every table has `id uuid` (04-conventions). Where a table also has a UNIQUE constraint, that UNIQUE is the real candidate key and the business key the workers use: `workpack_schedule(workpack_id)`, `workpack_print(workpack_id)`, `hour_journal_header(workpack_id)`, `cbs_activity(activity_ref)` and the others marked UNIQUE in §3–§6.

**Deliberate snapshots (N3).** The model is in 3NF except for these copies, each kept on purpose and traced to a story:
- `digital_timesheet.project_ref`, `wbs_ref`, `activity_ref` — the time sheet keeps the coding it was issued with (§5.7; BPA-15). `project_ref` is also reachable through `wbs_ref`.
- `hour_journal_line.role`, `designation` — copied at creation, never refreshed (§5.6; BPA-14).
- `assignment_file_row` raw text columns — the file as uploaded, including invalid values (§5.2; BPA-12, BPA-22).
- `worker_assignment_history.source_file` — the file name as shown in history; derivable from `assignment_file_id`, kept because BPA-13 names and asserts it (§5.4; PO, 29 Oct, C5).

### 1.2 Audit columns (Q-DM9, decided 28 Oct)

Every table in §3–§6 carries these four; they are **not repeated** in the column tables.

| Column | Type | Null | Note |
| --- | --- | --- | --- |
| `created_at` | `timestamptz` | NOT NULL | UTC |
| `created_by` | `text` | NOT NULL | Camunda username (D63) of the user whose action wrote the row (for a save worker, the user who completed the task); `bpa-service` (S25) when a job worker writes with no user in context (B12); literal `'seed'` for rows written by `R__seed_reference_data.sql`; `'system'` for the S22 start-up job |
| `updated_at` | `timestamptz` | NOT NULL | UTC; default `now()`, so it equals `created_at` on insert; set by the writer on update |
| `updated_by` | `text` | NOT NULL | as `created_by` |

`04-conventions.md` names the four columns only; types, nullability and the seed value are decided here (Q-DM9) and go into 04 with the L16 update (Ahsan).

`audit_log` (§6.1) is the only table **without** these four, because it is itself the audit record (D64).

### 1.3 The SOR column

Every field has exactly one SOR. The SOR column names:
- **POC database** — the POC owns the value. A reason is given on every such table, as the project rules require.
- **A real system** (D365 F&O, FMS, myPeople, P6, Camunda) — the value is a **seeded copy**, labelled with the system that owns it after go-live. Each such table carries `COMMENT ON TABLE` naming the SOR (09 S17).

**Surrogate keys.** `id uuid` primary keys have no SOR: POC-internal row identifiers that exist only because 04-conventions requires them and are never exchanged with another system. Shown as `—`.

**Foreign keys** (F7, F15). A column pointing at another table — a `uuid` to its `id` or a `text` `_ref` to its business key — carries the SOR of **the entity it identifies**, as the stories state it: `worker_id` → myPeople (BPA-14, BPA-15, BPA-22); `workpack_id`, `header_id`, `journal_line_id` → POC database; any `drawing_ref` → D365 F&O Document Control.

**Rows and columns (A11, Khitaba, approved by the PO 29 Oct).** The rule above applies to every table, including those whose rows the POC owns. A table's **SOR reason** line says why the POC holds the *row*; the SOR column says who owns each *value*. Jira BPA-15 and BPA-16 SOR Notes and the 09 change log were aligned to this on 29 Oct.

**Canonical labels (A9).** The SOR cell starts with exactly one of these labels; `COMMENT ON TABLE` / `COMMENT ON COLUMN` and the S17 CI test use the label only. Anything after the label (in brackets or after a dash) is a note, not part of the label.

| Label | Used for |
| --- | --- |
| `POC database` | values the POC owns |
| `Camunda identity` | usernames and group IDs |
| `myPeople` | Worker identity and attributes |
| `D365 F&O Project Management` | project, WBS |
| `D365 F&O Document Control` | drawings and revisions |
| `D365 F&O Product Information Management` | material master |
| `D365 F&O PPC` | material reservation (Traceability Number) |
| `D365 F&O Cost Control Report` | CBS code |
| `D365 F&O Finance` | actual cost per CBS and month (`cbs_actual_cost.actual_cost`; v0.7) |
| `D365 F&O Project Control (PCON)` | Look-Ahead plan dates |
| `D365 F&O Organisation` | department |
| `FMS` | Job Code, cutting sheet |
| `P6 via D365 PMS` | activity and its plan fields |
| `Corporate email system` | `app_user.email` (ASSUMPTION) |

### 1.4 Markers used in the column tables

| Marker | Meaning |
| --- | --- |
| **(A)** | ASSUMPTION — no story or decision states this; I inferred it |
| **worker-checked** | enforced by a job worker, not by the database (see §1.5) |
| **Q-DM*n*** | an item in §9 |
| **P*n*** | a PO decision of 28 Oct (§0) |

### 1.5 Rules the database cannot hold

Three categories of rule in the stories are **not** expressible as PostgreSQL constraints, and are listed as worker-checked rather than in the Constraint column:

1. **Rules referencing "today"** — `completion_date` not in the past (D20); `planned_start_date` and `planned_end_date` `>= today + lead_time_days` (D9, BPA-11). `CHECK` cannot call a non-`IMMUTABLE` function, and the clock is injected (09 S9).
2. **Rules referencing application config** — anything using `lead_time_days`, which is config, not data (§6.2).
3. **Cross-row and cross-table rules** — "every `workpack_material` has a reservation" (BPA-8).

All of these throw `WORKPACK_INVALID` or `SCHEDULE_INVALID` from the save worker, returning `validationMessages` (D56, 09 S14).

### 1.6 Group names

The seven Camunda groups (09 S6, BPA-25): `time-method-analyst`, `project-engineer`, `production-planner`, `workpack-owner`, `ppc-team`, `supervisor`, `production-team`. **From v0.7 eleven:** the same seven plus `timekeeper`, `production-supervisor`, `cost-controller`, `project-manager` (E2-D1; §13).

---

## 2. Domain map

Six domains (09 S16), plus one cross-cutting audit table. **30 tables** through v0.6 (v0.5 added `published_message`; v0.6 removed `user_role_scope`); **50 from v0.7** (V2 adds 20, listed in §13.0). The table below is the v0.6 map; the Epic 2 tables and their domains (A cost copies, D hours, E `variance_alert`, H progress and review, access scope and leave) are in §13.

| # | Domain | Tables | Count | SOR |
| --- | --- | --- | --- | --- |
| A | Reference data copies | `project_job_code`, `wbs`, `activity`, `cbs_activity`, `department`, `material`, `drawing`, `drawing_revision`, `material_reservation`, `cutting_sheet`, `lookahead_item`, `worker` | 12 | Real systems (copies) |
| B | Work Pack | `workpack`, `workpack_phase`, `workpack_material`, `workpack_schedule`, `workpack_print`, `release_signoff` | 6 | POC database |
| C | Assignment | `assignment_file`, `assignment_file_row`, `worker_assignment`, `worker_assignment_history`, `published_message` | 5 | POC database |
| D | Hours | `hour_journal_header`, `hour_journal_line`, `digital_timesheet`, `digital_timesheet_line` | 4 | POC database |
| E | Notification | `notification` | 1 | POC database |
| F | App user | `app_user` | 1 | POC database (the row); columns per §1.3: Camunda identity, myPeople, corporate email |
| G | Audit | `audit_log` | 1 | POC database |

### 2.1 ERD — the Work Pack spine

```mermaid
erDiagram
    activity ||--o{ workpack : "activity_ref"
    drawing ||--o{ workpack : "drawing_ref"
    department ||--o{ workpack : "department_ref"
    workpack ||--|{ workpack_phase : "has phases"
    workpack ||--|{ workpack_material : "has materials"
    workpack ||--o| workpack_schedule : "scheduled once"
    workpack ||--o| workpack_print : "printed once"
    workpack ||--o{ release_signoff : "sign-off attempts"
    workpack ||--o| hour_journal_header : "one header, created after save"
    material ||--o{ workpack_material : "material_ref"
    workpack_phase ||--o{ workpack_material : "phase must exist"
```

### 2.2 ERD — reference data copies (domain A)

```mermaid
erDiagram
    project_job_code ||--o{ wbs : "project_ref"
    wbs ||--o{ activity : "wbs_ref"
    activity ||--o| cbs_activity : "activity_ref"
    drawing ||--o{ drawing_revision : "drawing_ref"
    drawing ||--o{ cutting_sheet : "drawing_ref"
    drawing ||--o| lookahead_item : "design_dwg_ref (UNIQUE)"
    drawing ||--o{ material_reservation : "drawing_ref"
    material ||--o{ material_reservation : "material_ref"
    department {
        text department_ref UK
    }
    worker {
        text employee_ref UK "Badge No"
    }
```

### 2.3 ERD — assignment and hours (domains C, D)

```mermaid
erDiagram
    assignment_file ||--o{ assignment_file_row : "parsed rows"
    assignment_file ||--o{ worker_assignment_history : "assignment_file_id"
    assignment_file ||--o{ worker_assignment : "created by"
    workpack ||--o{ worker_assignment : "workpack_id"
    worker ||--o{ worker_assignment : "worker_id"
    workpack ||--o{ worker_assignment_history : "workpack_id"
    worker ||--o{ worker_assignment_history : "worker_id"
    workpack ||--o| hour_journal_header : "one header, created after save"
    hour_journal_header ||--|{ hour_journal_line : "header_id"
    worker ||--o{ hour_journal_line : "worker_id"
    hour_journal_line ||--o{ digital_timesheet : "journal_line_id (no UNIQUE)"
    workpack ||--o{ digital_timesheet : "workpack_id"
    worker ||--o{ digital_timesheet : "worker_id"
    digital_timesheet ||--o{ digital_timesheet_line : "Epic 2 fills"
    published_message {
        text sha256
        text workpack_number
    }
```

`worker_assignment_history.worker_assignment_id` is deliberately **not** drawn: it has no FK (F3). `published_message` has no FKs (§5.12).

### 2.4 ERD — app user and notification (domains E, F)

```mermaid
erDiagram
    app_user ||--o{ notification : "recipient_username"
    workpack ||--o{ notification : "workpack_id"
    worker }o..o| app_user : "same Badge No, no FK (Q-DM8)"
```

---

## 3. Domain A — reference data copies

All seeded by `R__seed_reference_data.sql` (09 S17, L2). None is written at runtime, with one exception: `drawing_revision` is seeded and then also written by the drawing-revisions endpoint from D365 events (D45, D53, G6).

**Seed reloads (A8).** Flyway re-runs the repeatable seed whenever its checksum changes. It therefore **upserts on each table's business key** (`INSERT … ON CONFLICT (<key>) DO UPDATE`), never deletes, and never touches `drawing_revision` rows that are not in the seed (rows written at runtime from events).

### 3.1 `project_job_code`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — (§1.3) | 04-conventions |
| `project_ref` | `text` | NOT NULL | **UNIQUE** | D365 F&O Project Management | BPA-6; C8a |
| `job_code_ref` | `text` | NOT NULL **(A)** | | FMS (created by the PCON Planner) | BPA-6; C8b |

`UNIQUE(project_ref)` enforces "one Job Code per project" — **ASSUMPTION** (D13). Two SORs in one table is deliberate; each *column* still has exactly one. Needs a column comment (§7.2).

### 3.2 `wbs`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `wbs_ref` | `text` | NOT NULL | UNIQUE | D365 F&O Project Management | BPA-6; C8c; **P1** |
| `project_ref` | `text` | NOT NULL **(A)** | FK → `project_job_code(project_ref)` | D365 F&O Project Management | BPA-6; C8a |

**Integration note (P1, PO 28 Oct).** In the target landscape D365 F&O sources WBS data from FMS, and a D365 F&O → FMS integration carries updates. The POC holds a seeded copy and implements neither flow; if made live, the FMS side is batch/file (project rule for partner-side integrations). The FRD conflict behind C8c (FRD-7 §7.4, §7.6 s1 name FMS) stays recorded; STAR question 2 stays open.

### 3.3 `activity`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `activity_ref` | `text` | NOT NULL | UNIQUE | P6 via D365 PMS | BPA-6; C13 |
| `activity_name` | `text` | NOT NULL **(A)** | | P6 via D365 PMS | BPA-6; C13 |
| `wbs_ref` | `text` | NOT NULL **(A)** | FK → `wbs(wbs_ref)` | D365 F&O Project Management | BPA-6; C8c |
| `fac_crpo` | `text` | NULL | | P6 via D365 PMS — **contradicted**: FRD-10 §10.8.1 calls it a D365-only field (C13) | BPA-6 |
| `fac_type` | `text` | NULL | | P6 via D365 PMS | BPA-6 |
| `fac_name` | `text` | NULL | | P6 via D365 PMS | BPA-6 |
| `discipline` | `text` | NULL | | P6 via D365 PMS | BPA-6 |
| `baseline_start` | `date` | NULL | | P6 via D365 PMS | BPA-6 |
| `baseline_end` | `date` | NULL | | P6 via D365 PMS | BPA-6 |
| `budgeted_units` | `numeric(9,2)` | NULL | | P6 via D365 PMS | BPA-6 |

The last seven are nullable on evidence: BPA-6 has an activity with no plan data (A-2299) and the Work Pack is still created. Nothing is validated against them (D17). Needs a column comment — `wbs_ref` has a different SOR from the table.

### 3.4 `cbs_activity`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `activity_ref` | `text` | NOT NULL **(A)** | FK → `activity(activity_ref)`; **UNIQUE** (derived **(A)**, F5) | P6 via D365 PMS | BPA-15 |
| `cbs_code_ref` | `text` | NOT NULL **(A)** | | D365 F&O Cost Control Report | BPA-15; D40 |

`UNIQUE(activity_ref)`: BPA-15 derives a single `cbs_code_ref` per time sheet from the activity, so an activity has at most one CBS code. An activity with **no** row gives a blank CBS (BPA-15, A-2299).

### 3.5 `department` — sourced table, non-key columns ASSUMPTION (Q-DM2)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `department_ref` | `text` | NOT NULL | UNIQUE | D365 F&O Organisation (financial dimension) | BPA-6; D18; 09 S20 |
| `name` | `text` | NOT NULL **(A)** | | D365 F&O Organisation | **(A)** |

Required by BPA-6 (option list; background "department Fabrication"), the `workpack.department_ref` FK and the locked `GET /api/v1/departments` (S20). Stories refer to departments by a readable value ("Fabrication", "Painting"); whether that value is the `department_ref` or the `name` is a seed choice — **(A)**: seed `department_ref` = the readable value, so story data works unchanged.

### 3.6 `material` — sourced table, non-key columns ASSUMPTION (Q-DM2)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `material_ref` | `text` | NOT NULL | UNIQUE | D365 F&O Product Information Management | BPA-6; C12, D54; 09 S20 |
| `description` | `text` | NOT NULL **(A)** | | D365 F&O Product Information Management | **(A)** |

### 3.7 `drawing` — sourced table, non-key columns ASSUMPTION (Q-DM2)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `drawing_ref` | `text` | NOT NULL | UNIQUE | D365 F&O Document Control | BPA-6, BPA-16; C15; 09 S20 |
| `title` | `text` | NOT NULL **(A)** | | D365 F&O Document Control | **(A)** |
| `project_ref` | `text` | NULL **(A)** | FK → `project_job_code(project_ref)` (V8, BPA-77) | D365 F&O Project Management | BPA-77 **(A)** |

Required by BPA-16: `POST /api/v1/drawing-revisions` returns **404 `Drawing not found`** for an unknown drawing, which only works if drawings exist independently of their revisions (G6).

**As built by BPA-77 (V8).** `drawing.project_ref` is **nullable** and says which project a drawing belongs to; nothing in the sources gives the link, so it and the seeded mapping are **ASSUMPTION**: DWG-118, 119, 121 and 130 belong to PRJ-139, DWG-140 and 141 to PRJ-140, DWG-150 and 151 to no project (a drawing with no project is in no project's tabs). `material_reservation` (§3.9) and `cutting_sheet` (§3.10) have no project of their own and reach one through their `drawing_ref`; an activity and its CBS (`cbs_activity`, §3.4) reach one through `activity.wbs_ref → wbs.project_ref`. These joins feed `GET /api/v1/projects/{projectRef}/master-data` (ProjectMasterDataRepository): Activities, Cost structure, Drawings (with the latest revision, the one most recently registered, D42), Reserved materials and Cutting sheets, each tab naming its system of record from `docs/03-sor-matrix.md`. `material` (the master) and `department` have no project and are not tabs. A user reads a project only with a `user_project` row (`ProjectScope`, BPA-77; reused by BPA-78 and BPA-79).

### 3.8 `drawing_revision`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `drawing_ref` | `text` | NOT NULL | FK → `drawing(drawing_ref)`; **UNIQUE(drawing_ref, revision)** | D365 F&O Document Control | BPA-8, BPA-16; C15 |
| `revision` | `text` | NOT NULL | part of the unique key | D365 F&O Document Control | BPA-16; D42 |
| `status` | enum (§7.1) `[IFR, IFA, IFI, IFC, As-Built, Superseded]` | NOT NULL | | D365 F&O Document Control | BPA-8, BPA-16; D23, D60 |
| `registered_at` | `timestamptz` | NOT NULL | | D365 F&O Document Control | BPA-16; D42 |

- **Read-only copy.** Seeded; at runtime written only by the drawing-revisions endpoint from a `DrawingRevised` event (D41, D45, D53). G6 phrases this as the API "marking the previous revision Superseded"; per D53 it applies only what the event reports.
- `revision` is **opaque text** — the POC never parses or orders the label (D42). Two definitions are in use, both sourced:
  - **Latest revision** (BPA-16, D42): most recent `registered_at`.
  - **Approval check** (BPA-8 SOR Notes, `drawingApproved`): status of the latest revision by `registered_at` **that is not Superseded** is IFC or As-Built.
  They give the same answer whenever the newest row is not Superseded, which is every seeded and story case; they differ only if D365 ever reported the newest revision as Superseded.
- `Superseded` is applied only as the event's `supersededRevision` reports it; the POC never decides it (D45, D53). If the event names no superseded revision, or one not in the copy (BPA-16 `Z9`), nothing is marked and, for `Z9`, a warning is logged.
- Approved = `IFC` or `As-Built` (D10, unchanged by D60). A drawing with **no** revision row gives `drawingApproved = false` (BPA-8, ASSUMPTION).
- **`supersededRevision` is not stored** (P3). It travels as a process variable from the `DrawingRevised` message to `SendTask_NotifyRecipients`, which prints it as "previous revision" in the email. When absent, the email's previous-revision field is blank **(A)**.

### 3.9 `material_reservation`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `traceability_number` | `text` | NOT NULL **(A)** | | D365 F&O PPC | BPA-8; C12, D54 |
| `drawing_ref` | `text` | NOT NULL **(A)** | FK → `drawing(drawing_ref)` | D365 F&O Document Control | BPA-8; C5 |
| `material_ref` | `text` | NOT NULL **(A)** | FK → `material(material_ref)` | D365 F&O Product Information Management | BPA-8; C12 |

Reservations are keyed by **drawing + material** (C5), not by Work Pack. `materialsReserved` is true when every `workpack_material` has a reservation for `(workpack.drawing_ref, material_ref)` — worker-checked, cross-table (BPA-8). Three different D365 modules appear here; all three columns need comments.

### 3.10 `cutting_sheet`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `cutting_sheet_ref` | `text` | NOT NULL **(A)** | | FMS (nesting) | BPA-10; D30 |
| `drawing_ref` | `text` | NOT NULL **(A)** | FK → `drawing(drawing_ref)` | D365 F&O Document Control | BPA-10; D30 |

Linked **by drawing**, not by Work Pack — the key and the empty case are ASSUMPTION (D30). No cutting sheet → the print shows `No cutting sheet available`.

### 3.11 `lookahead_item`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `design_dwg_ref` | `text` | NOT NULL **(A)** | FK → `drawing(drawing_ref)`; **UNIQUE** **(A)** (F14) | D365 F&O Document Control (§1.3) | BPA-11; D48 |
| `shop_drg_mark_plan_date` | `date` | NULL | | D365 F&O Project Control (PCON) | BPA-11; D48 |
| `assembly_plan_date` | `date` | NULL | | D365 F&O Project Control (PCON) | BPA-11; D48 |
| `weld_map_plan_date` | `date` | NULL | | D365 F&O Project Control (PCON) | BPA-11; D48 |

**Labels (A12, Khitaba, approved by the PO 29 Oct).** 03-sor-matrix and BPA-11 label the Look-Ahead *entity* PCON, which is right for the plan dates. `design_dwg_ref` identifies a drawing, so under §1.3 it carries Document Control; drawing numbers have one SOR across the model.
Matching key: **Design Dwgs = the Work Pack's drawing** (BPA-11). One row per drawing, because BPA-11 reads "the Look-Ahead row for DWG-118". No row → `No Look-Ahead plan dates for <drawing>` and scheduling proceeds. Read-only labels: Shop Drg Mark, Assembly / Integration, Weld Map Drawing. L8's "3 weeks per project" is met by spreading the seeded plan dates over three weeks; there is no week or project column.

### 3.12 `worker`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `employee_ref` | `text` | NOT NULL | **UNIQUE** | myPeople | BPA-22; C1, C11, C14, **C17** |
| `name` | `text` | NOT NULL **(A)** | | myPeople | BPA-22; C14 |
| `role` | `text` | NOT NULL **(A)** | | myPeople | BPA-22, BPA-14 |
| `designation` | `text` | NOT NULL **(A)** | | myPeople | BPA-22, BPA-14 |
| `agency_flag` | `boolean` | **NOT NULL** (stated) | | myPeople (the agency tag) | BPA-22; C11 — **ASSUMPTION**, field name and values unconfirmed (STAR question 7) |
| `cost_centre_ref` | `text` | NULL | | myPeople — **ASSUMPTION** that myPeople carries it; the code values are D365 financial-dimension codes, which does not change the SOR | BPA-15; D40 |

- `employee_ref` **holds the Badge No** (D59). Contradiction C17 is recorded in §10.1. Stories label it "Employee ID" on screen (BPA-15); the value is the Badge No.
- Worker **active status is not checked** in the POC (BPA-22, ASSUMPTION), so no `active` column exists (Q-DM5).

---

## 4. Domain B — Work Pack

### 4.1 `workpack`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_number` | `text` | NOT NULL | **UNIQUE**; `CHECK (workpack_number ~ '^WP-[0-9]{6}$')` | POC database (real SOR FMS, D47) | BPA-6; D15 |
| `activity_ref` | `text` | NOT NULL | FK → `activity(activity_ref)` | P6 via D365 PMS | BPA-6; C13 |
| `drawing_ref` | `text` | NOT NULL | FK → `drawing(drawing_ref)` | D365 F&O Document Control | BPA-6; C15 |
| `department_ref` | `text` | NOT NULL | FK → `department(department_ref)` | D365 F&O Organisation | BPA-6; D18 |
| `completion_date` | `date` | NOT NULL | **worker-checked**: not before today, Asia/Riyadh | POC database (C2) | BPA-6; D20, D28 |
| `status` | enum (§7.1) `[Draft, Released, In Progress, Completed]` | NOT NULL | default `Draft` **(A)** | POC database (C2) | BPA-6, BPA-9 |
| `assignment_state` | enum (§7.1) `[AwaitingFile, Assigning, Assigned, Replacing]` | **NULL** until the print is stored (stated) | | POC database | BPA-10, BPA-12, BPA-13; **D61** |
| `process_instance_key` | `bigint` | NOT NULL | **UNIQUE** | POC database — re-run key | BPA-6; D65 |

**SOR reason:** the POC plays FMS's role for Work Packs. Real SOR FMS, copied to D365 via Int-4.1 (C2, D47). Batch/file if made live.

Notes:
- `workpack_number` is generated, read-only, gaps allowed (D15, ASSUMPTION). Generator (A2): `CREATE SEQUENCE bpa.workpack_number_seq MAXVALUE 999999 NO CYCLE` (so `lpad` never truncates); `save-workpack` formats `'WP-' || lpad(nextval('bpa.workpack_number_seq')::text, 6, '0')`. A rolled-back save leaves a gap, which D15 allows. The format `CHECK` is safe because the POC generates every value.
- **No `created_by` business column** (P4): the creator is the audit `created_by`, the Camunda username (D63).
- `process_instance_key UNIQUE` is what makes `save-workpack` idempotent on retry (D65, 09 S7).
- **No `project_ref` column.** A Work Pack's project is derived from its activity (BPA-16, C8a); storing it would create a second copy of one value.
- **As built by BPA-78.** The project is chosen **at the start**: `POST /api/v1/workpacks` carries `{ projectRef }`, `ProjectScope` (BPA-77) refuses a project the user has no `user_project` row for (403 "Project PRJ-142 is not assigned to you", the same for an unknown project) before Camunda is called, so no instance starts, and the instance carries `projectRef` as a process variable (read-only on the Create Work Pack task). Still **no `project_ref` column**: the Work Pack's project stays its activity's, and the save step keeps them equal by refusing an activity of another project ("Project activity A-2206 is not in project PRJ-139", **ASSUMPTION**; skipped for an instance started before BPA-78, which has no `projectRef`). Jira's SOR Notes name `workpack.project_ref`; it is not a column.
- **As built by BPA-79.** Reads of Work Packs are limited to the user's projects (`ProjectScope`, BPA-77). `GET /api/v1/workpacks` lists only Work Packs whose activity's project (activity → WBS → `project_ref`) is one of the caller's `user_project` rows; no rows gives an empty list, and `?project=` only narrows within them (a project that is not the user's gives an empty list, not a 403; **ASSUMPTION**). The three BPA-73 reads (`GET /api/v1/workpacks/{n}`, `/history`, `/open-tasks`) answer 403 "Project PRJ-142 is not assigned to you" for another project's Work Pack; an unknown number stays 404. One rule for every persona, ppc-team included. The task inbox, `/print` and `/look-ahead` are not scoped here (proposed as a new story). `personas.yaml`: six more personas get PRJ-139 and PRJ-140 (**ASSUMPTION**). Still no `project_ref` column.

### 4.2 `workpack_phase`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)`; **UNIQUE(workpack_id, phase)** | POC database | BPA-6 |
| `phase` | enum (§7.1) `[Engineering, Cutting, Welding, Finishing]` | NOT NULL | part of the unique key | POC database | BPA-6; FRD-7 §7.4 |
| `manhours` | `numeric(7,2)` | NOT NULL | `CHECK (manhours > 0 AND manhours <= 99999.99)` | POC database | BPA-6; **D14** |

**SOR reason:** part of the Work Pack, which the POC masters (C2, D47).
**Corrections update rows in place** (F13): `save-workpack` on a BPA-23 correction updates an existing `(workpack_id, phase)` row, inserts new phases, and deletes only phases no longer selected. Delete-and-reinsert would change `id` and break the BPA-23 audit row (old value 250 → new 300 on the same record).
`save-workpack` checks for a duplicate phase first and throws `WORKPACK_INVALID` with `Phase Cutting is listed twice` (BPA-6; D56); `UNIQUE(workpack_id, phase)` is the backstop, not the source of the message (A5). Boundaries proven in BPA-6: 0 rejected, 0.01 accepted, 0.001 rejected (2 dp), 99999.99 accepted, 100000 rejected. The worker checks the 2-decimal rule before saving so the message is exact; `numeric(7,2)` would otherwise round silently.

### 4.3 `workpack_material`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)`; part of the composite FK below | POC database | BPA-6 |
| `material_ref` | `text` | NOT NULL | FK → `material(material_ref)`; part of **UNIQUE (workpack_id, phase, material_ref)** (N1) | D365 F&O Product Information Management | BPA-6; C12; D74 |
| `phase` | enum (§7.1) | NOT NULL | composite FK `(workpack_id, phase)` → `workpack_phase(workpack_id, phase)` `DEFERRABLE INITIALLY DEFERRED` (Q-DM6, decided 28 Oct) | POC database | BPA-6; **D16** |

**SOR reason:** part of the Work Pack, which the POC masters (C2, D47).
The composite FK is defence in depth; `save-workpack` still checks D16 first so the user sees `Phase Finishing is not selected for this Work Pack` rather than a constraint violation (D56). It is **deferred to commit** (F13) so a correction that moves materials and removes a phase in one save does not depend on statement order.

**Candidate key (N1, D74; accepted by the PO 29 Oct, amends Q-DM4).** `UNIQUE (workpack_id, phase, material_ref) DEFERRABLE INITIALLY DEFERRED` **(A: deferred for the same statement-order reason as the composite FK, F13)**. A material may appear in several phases of a Work Pack but only once per phase. `save-workpack` checks first and throws `WORKPACK_INVALID` with `Material <material_ref> is listed twice for phase <phase>`, e.g. `Material MAT-PIPE-06 is listed twice for phase Cutting` (ASSUMPTION wording, BPA-6); the constraint is the backstop.

**Updates in place (A4, F13).** Rows are matched by `id`, carried in the task variables: the React screen round-trips each material line's `id`. The worker updates lines that arrive with an `id`, inserts those without one, and deletes the Work Pack's other lines. `id` joins the S14 per-task variable allow-list (§6.3).

### 4.4 `workpack_schedule`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | **UNIQUE**; FK → `workpack(id)` | POC database | BPA-11; D27, D65 |
| `planned_start_date` | `date` | NOT NULL | **worker-checked**: `>= today + lead_time_days`, Asia/Riyadh | POC database | BPA-11; D9, D28 |
| `planned_end_date` | `date` | NOT NULL | `CHECK (planned_end_date >= planned_start_date)`; **worker-checked**: `>= today + lead_time_days`, Asia/Riyadh (F10) | POC database | BPA-11; D9 |
| `scheduled_by` | `text` | NOT NULL | Camunda username | Camunda identity | BPA-11; D63 |

**SOR reason:** schedule of a POC-mastered Work Pack (C2).
`UNIQUE(workpack_id)` carries **D27, no rescheduling**. The lead-time rule applies to **both** dates (BPA-11 outline: planned start 27 Oct rejected, 28 Oct accepted, planned end 27 Oct rejected, each "Date cannot be earlier than 28 Oct 2026"). The worker checks lead time before end ≥ start, so a planned end of 27 Oct gets the lead-time message. Planned end after `completion_date` is **allowed** with a non-blocking notice (D26); equal dates give no notice. `scheduled_by` is kept (unlike P4) because BPA-11 asserts on it and it is not always the row's creator.

### 4.5 `workpack_print`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | **UNIQUE**; FK → `workpack(id)` | POC database | BPA-10; D29 |
| `file` | `bytea` | NOT NULL | the PDF | POC database | BPA-10; D29 |
| `sha256` | `text` | NOT NULL | unchanged on a re-run | POC database | BPA-10; 09 S1 |
| `generated_at` | `timestamptz` | NOT NULL | | POC database | BPA-10 |

**SOR reason:** record of the print issued to the shop floor (FRD-7 §7.3.3 audit trail).
The stable `sha256` on re-run is achievable only because the PDF's creation date comes from the injected clock (09 S1).

### 4.6 `release_signoff`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)` | POC database | BPA-9 |
| `task_key` | `bigint` | NOT NULL | **UNIQUE** — re-run key | POC database | BPA-9; D65, 09 S7 |
| `decision` | enum (§7.1) `[Approved, Declined]` | NOT NULL | | POC database | BPA-9 |
| `decline_reason` | `text` | NULL | `CHECK (decision <> 'Declined' OR btrim(coalesce(decline_reason, '')) <> '')` (F16) | POC database | BPA-9; D3 |
| `signed_off_by` | `text` | NOT NULL | Camunda username | Camunda identity | BPA-9; D63 |
| `signed_off_at` | `timestamptz` | NOT NULL | | POC database | BPA-9 |

**SOR reason:** approval record of the POC workflow.
Many rows per Work Pack — decline history lives here while `confirmMessage` keeps only the latest reason (D51). The backend also returns 400 `Reason is required` (09 S14).

---

## 5. Domains C, D, E, F

### 5.1 `assignment_file` (C)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `file_name` | `text` | NOT NULL **(A)** | | POC database | BPA-12 |
| `sha256` | `text` | NOT NULL | **indexed, not unique** (D70) | POC database | BPA-12; D33 r7; D70; D73 |
| `uploaded_by` | `text` | NOT NULL | Camunda username | Camunda identity | BPA-12; D63 |
| `received_at` | `timestamptz` | NOT NULL | | POC database | BPA-12 |
| `outcome` | `text` | NULL | file-level result line (§7.3); **NULL when the rows carry the outcomes** (D70, D73) | POC database | BPA-12; D49; D70; D73 |

**SOR reason:** POC intake log of uploaded assignment files (FRD-7 §7.3.3 audit trail; D49, D58; BPA-12 "Upload is recorded") (F9).
**No `workpack_id`** — one file may carry rows for several Work Packs (D33 rule 3).

**Duplicate files (D73, amends D70; Khitaba, approved by the PO 29 Oct; ASSUMPTION).** The check is **per Work Pack**, on `(sha256, workpackNumber)`, the same pair as the G10 message ID:
- A Work Pack already published from an earlier upload with the same `sha256` (a row in `published_message`, §5.12) gets the **row** outcome `Already processed in an earlier upload`, and nothing is published for it.
- Other Work Packs in the file are processed normally, so a file that was not routed, or only partly routed, can be resent unchanged, as D62 tells the user.
- The **file-level** outcome `File already processed` applies only when every Work Pack in the file was published before; then `outcome` holds it and no row outcome is needed.

Every upload, duplicates included, gets its own row, so `GET /api/v1/assignment-files/{id}/result` always has something to show. "Has this file published for this Work Pack" is read from committed database state (`published_message`), never from the engine (B3; Usama's requirement).

### 5.2 `assignment_file_row` (C)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `assignment_file_id` | `uuid` | NOT NULL | FK → `assignment_file(id)` | POC database | BPA-12; D49 |
| `row_number` | `integer` | **NULL** | NULL only on a synthetic row (F1) | POC database | BPA-12, BPA-13 |
| `workpack_number` | `text` | NULL | **raw** — not an FK | POC database | BPA-12 |
| `badge_no` | `text` | NULL | **raw** — not an FK | POC database | BPA-12; D59 |
| `estimated_hours_raw` | `text` | NULL | **raw**, unparsed | POC database | BPA-12; D59 |
| `remarks` | `text` | NULL | **unbounded** — see note | POC database | BPA-12 |
| `outcome` | `text` | **NULL** | one of the row outcomes in §7.3; `CHECK (outcome IS NOT NULL OR wp_outcome IS NOT NULL)` (C1) | POC database | BPA-12, BPA-13, BPA-22; D49 |
| `wp_outcome` | `text` | NULL | `CHECK (wp_outcome IS NULL OR wp_outcome = 'Replacement not applied: file has rejected rows')` (B1) | POC database | BPA-13 scenarios 3 and 9; D71 |

**SOR reason:** per-row intake log and the source the result is rebuilt from (D49).

Deliberate choices:
- The four input columns are **raw text and nullable**, because a row must be logged even when invalid. `estimated_hours_raw` keeps `abc` so BPA-22 can answer `Estimated hours must be a number`; `badge_no` keeps `E9999` so it can answer `Worker not in worker master data`. Foreign keys here would make the unhappy paths unloggable.
- `remarks` is **unbounded `text`**, unlike `worker_assignment.remarks`. A 251-character value must be stored to be rejected with `Remarks can be at most 250 characters`.
- **Who writes `outcome` (B6).** The upload endpoint writes `Workpack number is required` and the routing and duplicate outcomes at intake. A row routed to its Work Pack starts `Pending` and is overwritten by `validate-worker-assignment` (D49) or, for a replacement, by `replace-worker-assignment`, which also writes the other required-field outcomes (BPA-22). The writer of each string is listed in §7.3.
- **Two outcomes on one row (B1, Ahsan; C1, PO).** A row's own result is in `outcome`; the Work Pack-level `Replacement not applied: file has rejected rows` (D71) is in `wp_outcome`, shown after `outcome`. A rejected row of a Work Pack not applied carries both (BPA-13 scenario 9). For a valid row of such a Work Pack, `replace-worker-assignment` sets `outcome` from `Pending` to NULL and writes only `wp_outcome`; it never reads `Assigned` **(A)**, no source states it. A joined single string was rejected because `"; "` already occurs inside three §7.3 strings. The API result gains `wpOutcome` after `outcome`.
- **Synthetic rows (F1, ASSUMPTION).** When a replacement removes a Worker who has hours loaded, `replace-worker-assignment` writes a row with `row_number` NULL, the Work Pack number, the Worker's Badge No and outcome `Hours loaded; not removed`, so the rebuilt result shows it (BPA-13 scenario 2). The result lists synthetic rows after the file's rows. Partial unique index `UNIQUE (assignment_file_id, workpack_number, badge_no) WHERE row_number IS NULL`, written with `ON CONFLICT DO NOTHING`, so a retry does not duplicate them (B5).
- **Worker name in the result (B15, D59; Khitaba, approved by the PO 29 Oct).** The result's `worker_name` column (BPA-12) is the master name, from joining `badge_no` to `worker.employee_ref` when the result is built; blank when the Badge No is not in the worker master **(A)**. It is not stored here.

### 5.3 `worker_assignment` (C)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)`; **UNIQUE(workpack_id, worker_id)** | POC database | BPA-22; D32 |
| `worker_id` | `uuid` | NOT NULL | FK → `worker(id)`; part of the unique key | myPeople (§1.3) | BPA-22; BPA-14, BPA-15 (SOR); C1, C14 |
| `estimated_hours` | `numeric(7,2)` | NOT NULL | `CHECK (estimated_hours > 0 AND estimated_hours <= 99999.99)` | POC database | BPA-22; D14 |
| `remarks` | `text` | NULL | `CHECK (char_length(remarks) <= 250)` (F6) | POC database | BPA-22; D59 |
| `flag` | enum (§7.1) `[HoursLoadedNotRemoved]` | NULL | set by BPA-13 only | POC database | BPA-13 |
| `assignment_file_id` | `uuid` | NOT NULL **(A)** | FK → `assignment_file(id)` | POC database | BPA-22 |

**SOR reason:** POC workflow state; the real equivalent is FMS via Int-5 (D38).
`UNIQUE(workpack_id, worker_id)` carries D32 — the same worker twice on one Work Pack rejects **both** rows; the same worker on two Work Packs is valid. It is also the idempotency key for `validate-worker-assignment` (09 S7).
On a replacement, `assignment_file_id` is updated to the replacement file for Workers it adds or replaces **(A)**. A removed Worker's row is **deleted** after its `Removed` history row is written — **(A)**: BPA-13 says only "no longer assigned"; deletion is chosen so the history table, not a status column, is the record of removals. A removed Worker with hours loaded keeps the row and gets `flag = HoursLoadedNotRemoved` (BPA-13). No story clears the flag; it stays until a later replacement removes the Worker once no hours are loaded **(A)** (B14).
**Re-adding a removed Worker** (D72, ASSUMPTION): a new `worker_assignment` row is inserted (the old one was deleted), the existing journal line is reopened (`Open`, new estimated hours) and the time sheet reset to `Draft`; the unique keys in §5.6 and §5.7 are therefore never hit. History records `Added`.

### 5.4 `worker_assignment_history` (C)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `worker_assignment_id` | `uuid` | NOT NULL | **no FK** — historical identifier (F3) | POC database | BPA-13; D38 |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)` | POC database | BPA-13 |
| `worker_id` | `uuid` | NOT NULL | FK → `worker(id)` | myPeople (§1.3) | BPA-13 |
| `old_estimated_hours` | `numeric(7,2)` | **NOT NULL** | `CHECK (>= 0)`; **0 on `Added`** | POC database | BPA-13 AC; D38 |
| `new_estimated_hours` | `numeric(7,2)` | **NOT NULL** | `CHECK (>= 0)`; **0 on `Removed`** | POC database | BPA-13 AC; D38 |
| `change_type` | enum (§7.1) `[Added, Replaced, Removed]` | NOT NULL | | POC database | BPA-13; D38 |
| `source_file` | `text` | NOT NULL **(A)** | the replacement file's `file_name`; deliberate snapshot (N3), kept because BPA-13 asserts it (C5) | POC database | BPA-13 scenario 1; D38 |
| `assignment_file_id` | `uuid` | NOT NULL **(A)** | FK → `assignment_file(id)`; part of the idempotency key (F12) | POC database | BPA-13 scenario 8 |

**SOR reason:** audit of POC workflow state (FRD-7 §7.3.3; FRD-5-12 §5.12.5.5).

- **Hours use 0, not NULL, for the absent side.** BPA-13 asserts `E1021 40 to 50 "Replaced"`, `E1150 0 to 30 "Added"` and `E1099 60 to 0 "Removed"`. D14's `> 0` rule therefore does **not** apply here — this is a record of change, not a validated input.
- **Idempotency** (BPA-13 scenario 8, no duplicate history): `UNIQUE(worker_assignment_id, change_type, assignment_file_id)` **(A)** — one entry per assignment, change and file. A retried `replace-worker-assignment` inserts with `ON CONFLICT DO NOTHING` (09 S7). `assignment_file_id` is an addition to BPA-13's column list, needed because `file_name` repeats.
- A Worker in the file with **unchanged** hours gets no history row **(A)** (BPA-13 scenario 2 keeps E1021 at 40 and asserts nothing about its history).
- A Worker removed while hours are loaded is **not** removed, so gets no `Removed` row **(A)**; the flag on `worker_assignment` records it.

### 5.5 `hour_journal_header` (D)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | **UNIQUE**; FK → `workpack(id)` | POC database | BPA-7 |
| `estimated_manhours` | `numeric(9,2)` | NOT NULL | sum of the Work Pack's phase man hours | POC database | BPA-7 |
| `locked` | `boolean` | NOT NULL | default `false`; true at sign-off | POC database | BPA-7, BPA-9; D8 |

**SOR reason:** the real SOR is the D365 Project Hour Journal (Int-4.1); the POC simulates D365.
`numeric(9,2)`, wider than its parts, because it is a sum. `UNIQUE(workpack_id)` makes `create-hour-journal-header` an upsert, skipped once `locked` (BPA-7).

### 5.6 `hour_journal_line` (D)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `header_id` | `uuid` | NOT NULL | FK → `hour_journal_header(id)`; **UNIQUE(header_id, worker_id)** | POC database | BPA-14 |
| `worker_id` | `uuid` | NOT NULL | FK → `worker(id)`; part of the unique key | myPeople (§1.3) | BPA-14; C1, C14 |
| `role` | `text` | NOT NULL **(A)** | **snapshot**, not refreshed (N3) | myPeople (the value) | BPA-14; C14 |
| `designation` | `text` | NOT NULL **(A)** | **snapshot**, not refreshed (N3) | myPeople (the value) | BPA-14; C14 |
| `estimated_hours` | `numeric(7,2)` | NOT NULL | | POC database | BPA-14 |
| `status` | enum (§7.1) `[Open, Closed]` | NOT NULL | default `Open`; `Closed` set **only** by BPA-13 | POC database | BPA-14, BPA-13 |

**SOR reason:** the real SOR is the D365 Project Hour Journal (Int-5); the POC simulates D365.
`role` and `designation` are copies taken at creation and never refreshed (BPA-14). Holding a snapshot does not make the POC their owner.

### 5.7 `digital_timesheet` (D)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `worker_id` | `uuid` | NOT NULL | FK → `worker(id)`; **UNIQUE(worker_id, workpack_id)** | myPeople (§1.3) | BPA-15; C1 |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)`; part of the unique key | POC database | BPA-15 |
| `journal_line_id` | `uuid` | NOT NULL **(A)** | FK → `hour_journal_line(id)` | POC database | BPA-15 |
| `project_ref` | `text` | **NOT NULL** (stated) | derived from the activity | D365 F&O Project Management | BPA-15; C8a, D40 |
| `wbs_ref` | `text` | **NOT NULL** (stated) | derived from the activity | D365 F&O Project Management | BPA-15; C8c, D40, P1 |
| `activity_ref` | `text` | NOT NULL **(A)** | | P6 via D365 PMS | BPA-15; C13 |
| `cbs_code_ref` | `text` | **NULL** (stated) | from `cbs_activity` | D365 F&O Cost Control Report | BPA-15; D40 |
| `cost_centre_ref` | `text` | **NULL** (stated) | copied from `worker.cost_centre_ref` | myPeople (ASSUMPTION, D40) | BPA-15; D40 |
| `submission_status` | enum (§7.1) `[Draft, Cancelled]` | NOT NULL | default `Draft` **(A)**; Epic 2 adds values | POC database | BPA-15, BPA-13; D7 |

**SOR reason:** the real SOR is the D365 timesheet / digital tab (D36).
Only Project ID and WBS are mandatory (FRD-5-12 §5.12.8.1 via D40). `project_ref`, `wbs_ref`, `activity_ref` are **copies** taken at creation, so the time sheet keeps the coding it was issued with **(A)**. `submission_status` gaining values in Epic 2 is the strongest argument for Q-DM1.

### 5.8 `digital_timesheet_line` (D)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `digital_timesheet_id` | `uuid` | NOT NULL | FK → `digital_timesheet(id)` | POC database | BPA-13; D36 |
| `work_date` | `date` | NOT NULL **(A)** | | POC database | BPA-13; D36 |
| `phase` | enum (§7.1) | NOT NULL **(A)** | | POC database | BPA-13; D36 |
| `hours` | `numeric(7,2)` | NOT NULL **(A)** | | POC database | BPA-13; D36 |

**SOR reason:** simulates the D365 timesheet detail (D36); defined in Epic 1, filled by Epic 2.
Epic 1 creates no rows; tests seed them. "Hours loaded" = at least one line with `hours > 0` (BPA-13). Grain and uniqueness belong to Epic 2 and arrive as a `V2__` change (Q-DM4, not blocking).

### 5.9 `notification` (E)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `workpack_id` | `uuid` | NOT NULL | FK → `workpack(id)`; part of the unique key | POC database | BPA-16 |
| `drawing_ref` | `text` | NOT NULL | part of the unique key | D365 F&O Document Control | BPA-16 |
| `revision` | `text` | NOT NULL | part of the unique key | D365 F&O Document Control | BPA-16 |
| `recipient_username` | `text` | NOT NULL | FK → `app_user(username)`; part of the unique key | Camunda identity | BPA-16; D63 |
| `channel` | enum (§7.1) `[Email, InSystem]` | NOT NULL | part of the unique key | POC database | BPA-16; D44 |
| `sent_at` | `timestamptz` | NOT NULL | | POC database | BPA-16 |

**SOR reason:** output of the POC workflow (D44).
**UNIQUE(workpack_id, drawing_ref, revision, recipient_username, channel)** is the idempotency key for `send-revision-notice` (09 S7). D44 sends **one email per recipient per revision listing the affected Work Packs**, so the email is recorded as one `Email` row per Work Pack listed **(A)**. The dedupe check before sending is on `(drawing_ref, revision, recipient_username, channel = Email)` — any existing row means the email went — and all rows for one email are written in one transaction, so a retry never sends twice. Only Work Packs with status `Released` or `In Progress` are notified (BPA-16). Read endpoint: `GET /api/v1/me/notifications` (BPA-16; supersedes D44's `?recipientId=`).


**As built by BPA-74 (E2-24; V7).** The table now also holds the **hours reminders** of `send-hours-reminder` (FRD-5-12 §5.12.10). V7 makes `drawing_ref` and `revision` NULL-able and adds `kind` text NOT NULL DEFAULT `DrawingRevision` CHECK IN (`DrawingRevision`, `HoursReminder`), `message` text and `reminder_key` text. A CHECK keeps each kind complete: a `DrawingRevision` row has its drawing and revision, an `HoursReminder` row has its message and key. The existing UNIQUE key above stays for the drawing notices (its NULLs never collide with a reminder row); a partial unique index on `(reminder_key, recipient_username, channel) WHERE kind = 'HoursReminder'` is the reminder's idempotency key. `reminder_key` is `<process instance key>:<step>:<element instance key of the timer firing>`: a retried job writes nothing twice, and the next day's firing (a new element instance) writes again. A reminder row is one per user and channel, `workpack_id` the Work Pack's, `message` the text "Hours for <workpackNumber> are waiting for your decision since <d MMM yyyy>" (the date Asia/Riyadh). It is sent when the open submission of the instance at the step reached it 48 hours ago (`submitted_at` for the Timekeeper, else the `decided_at` of the previous step's Validated or Approved decision), and the hours' new round restarts the count (its own `submitted_at`). The email is recorded as an `Email` row with the same key (an existing row means the email went; at-least-once, **ASSUMPTION** as BPA-16). The dedupe check of the drawing email (`emailRecorded`) is limited to `kind = DrawingRevision`. `GET /api/v1/me/notifications` lists both kinds, newest first (`kind`, and `message` or the drawing fields). Every row written is audited per column (D64) by `bpa-service`. `bpa-service` reads the members of timekeeper, production-supervisor and ppc-team (GROUP READ, **ASSUMPTION**, as BPA-16 and BPA-64).

### 5.10 `app_user` (F)

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `username` | `text` | NOT NULL | **PRIMARY KEY** (the 04-conventions exception) | Camunda identity | BPA-6/9/11/16; D63, 09 S5/S6 |
| `employee_ref` | `text` | NOT NULL **(A)** | Badge No; **no FK** (Q-DM8) | myPeople | BPA-16; D19, D59 |
| `email` | `text` | NOT NULL **(A)** | | Corporate email system — **ASSUMPTION** | BPA-16; D19 |

**SOR reason for the row's existence:** it links a Camunda username to a myPeople worker and an email address; neither Camunda nor myPeople holds both.
At runtime written **only** by the S22 start-up job from `personas.yaml` (L2), as an **upsert** — never delete-and-insert, because `notification` references it. Outside `audit_log` (Q-DM11).
**Tests (B7, Usama).** The S22 job runs only with profile `local` or `showcase`, so tests write the `app_user` rows they need (for example BPA-16's `workpack-owner` and `project-engineer`) as fixtures, with a setup assertion that fails loudly when they are absent. A skip was rejected: CI would go green with the behaviour untested. L2's "only writer" applies at runtime.

### 5.11 `user_role_scope` — removed in v0.6

Dropped by the PO decision 2 Nov 2026, BPA-44: access is by Camunda group only, so the POC holds no department or project scope. The section number is kept so references elsewhere stay valid.

### 5.12 `published_message` (C) — new in v0.5

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | 04-conventions |
| `sha256` | `text` | NOT NULL | **UNIQUE (sha256, workpack_number)** | POC database | B3 (Usama); D73 |
| `workpack_number` | `text` | NOT NULL | part of the unique key; not an FK **(A)** | POC database | B3; D73 |
| `published_at` | `timestamptz` | NOT NULL | default `now()`: the claim time, set before the send | POC database | B3 |

**SOR reason:** the POC's own record of which file content it has sent to which Work Pack. It is the duplicate guard for D73 and replaces the per-file "published" idea (B3, Usama, 29 Oct).

- **Claim, then send.** Only for a Work Pack group that will be sent (state `AwaitingFile` or `Assigned`, §8), the endpoint inserts `(sha256, workpack_number)` with `ON CONFLICT DO NOTHING` inside its transaction. Zero rows affected means the pair was already published: the rows read `Already processed in an earlier upload` and nothing is sent. Otherwise it commits and then sends the message. Groups answered at intake (not found, not Released, not ready, `Assigning`, `Replacing`) never claim, so they can be resent (D73).
- **Undo on failure (C2, PO 29 Oct).** If nothing correlates, the endpoint deletes the claim in a compensating transaction before answering, so a resend is accepted (BPA-12): on the `AwaitingFile` path the state goes back from `Assigning` (BPA-105) and the rows read `Not processed: Work Pack not ready; resend the file` (D62); on the `Assigned` (replacement) path the state reverts and the rows read `Replacement already in progress` (C3, §8).
- **At-most-once (accepted).** A crash between the commit and the send leaves a claim with no message. The user's resend would then read `Already processed in an earlier upload`. Closing that gap needs a transactional outbox: the production answer, not built for the POC.
- **Concurrent uploads.** Two identical uploads at the same moment cannot both claim the pair; the UNIQUE constraint decides.
- `assignment_file` has no `published` column: whether a file published anything is derived by joining on `sha256`.
- Written by the upload endpoint as the result of a user's upload, so `created_by` holds the uploader (§1.2). Not audited (it is itself a log).
- **Also `WorkPackAssigned` (BPA-49).** The row `(sha256 = 'WorkPackAssigned', workpack_number)` records that the Work Pack's timesheet process was started; here `sha256` holds the message name, not a hash (no V3). Unlike the upload, the message is published first and the row written after: a crash in between leaves no row, and the retry publishes again, which Camunda drops while an instance with the same correlation key is active.
- `published_message` is **not** the G10 message ID mechanism: with TTL 0 (D62) Camunda does not reject a duplicate message ID (ADR 0007), so the database is the guard.

---

## 6. Domain G and non-tables

### 6.1 `audit_log`

| Column | Type | Null | Constraint | SOR | Source |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | PK | — | |
| `table_name` | `text` | NOT NULL | | POC database | BPA-23; D64 |
| `record_id` | `uuid` | NOT NULL | no FK (any audited table) | POC database | BPA-23; D64 |
| `column_name` | `text` | NOT NULL | | POC database | BPA-23; D64 |
| `old_value` | `text` | NULL | null on insert | POC database | BPA-23; D64 |
| `new_value` | `text` | NULL | null on delete | POC database | BPA-23; D64 |
| `username` | `text` | NOT NULL | Camunda username of the user whose action made the change; `bpa-service` when no user is in context (B12, §1.2) | Camunda identity | BPA-23; D63 |
| `changed_at` | `timestamptz` | NOT NULL | **UTC** | POC database | BPA-23; D64 |

**SOR reason:** audit trail of POC-mastered data (FRD-7 §7.3.3).
One row **per changed business column**, written by the save workers in the same transaction, readable by tests (D64). The four audit columns (§1.2) are **not** logged (A3); otherwise every update would add `updated_at` and `updated_by` rows and BPA-23's single-row assertion would fail.
Index: `(table_name, record_id)` (A15), the lookup the tests and any audit screen use.

**Value format (F11, ASSUMPTION).** `old_value` and `new_value` hold a canonical text form so tests can assert BPA-23's `250` → `300`:
- numbers: plain decimal, trailing zeros and a trailing point removed (Java `BigDecimal.stripTrailingZeros().toPlainString()`): `250.00` → `250`, `0.50` → `0.5`
- dates: ISO 8601 `YYYY-MM-DD`
- timestamps: ISO 8601 UTC with `Z`
- booleans: `true` / `false`
- enums and text: as stored
- `uuid`: canonical lower-case form
- `bytea` (`workpack_print.file`): not logged by value; logged as `sha256:<hex>` of the content **(A)** (A3)

Scope: the POC-mastered tables of domains B–E. Out of scope: reference-data copies (seed-only), domain F (`app_user`, written only by S22) — Q-DM11 — and `published_message` (itself a log, §5.12). BPA-23's worked example: table `workpack_phase`, column `manhours`, old `250`, new `300`.

### 6.2 Not a table: `lead_time_days`

BPA-11: *"lead_time_days — POC configuration parameter, default 7 (D9, PO)"*. Application configuration (`app.lead-time-days: 7`), not a row, so a test can override it without a migration.

BPA-51 (decision a, Khitaba for the PO, 10 Nov 2026): the same pattern for the daily limit, `app.daily-hours-limit: 16` (hours one Worker can have on one date over all Work Packs). It is passed to `Decision_HoursWithinBudget` as the input `dailyHoursLimit` at save (`HourLineService`) and at send (`PrepareHoursSubmissionWorker`), and the message "Worker <badge> would exceed <limit> hours on <date>" takes the same value. 16 is an ASSUMPTION (FRD-5-12 §5.12.5.2 #7: "e.g., 16h", E2-D6).

### 6.3 Not a table: the per-task variable allow-list

BPA-26: *"Per-task variable allow-list — backend configuration (not data)."* Lives in config (09 S14). Includes each `workpack_material` line's `id` for the create and correct tasks (A4, §4.3).

### 6.4 Not a table: `supersededRevision`

Process variable only (P3, §3.8).

---

## 7. Enumerations, comments and vocabularies

### 7.1 Enumerated columns

Implemented as `text` + `CHECK` (Q-DM1, decided 28 Oct).

| Enum | Values | Used by | Source |
| --- | --- | --- | --- |
| Work Pack status | `Draft`, `Released`, `In Progress`, `Completed` | `workpack.status` | BPA-6; FRD-7 |
| Assignment state | `AwaitingFile`, `Assigning`, `Assigned`, `Replacing` | `workpack.assignment_state` | **D61** (amends 09 G7) |
| Phase | `Engineering`, `Cutting`, `Welding`, `Finishing` | `workpack_phase.phase`, `workpack_material.phase`, `digital_timesheet_line.phase` | BPA-6; FRD-7 §7.4 |
| Drawing status | `IFR`, `IFA`, `IFI`, `IFC`, `As-Built`, `Superseded` | `drawing_revision.status` | D23 + **D60** |
| Sign-off decision | `Approved`, `Declined` | `release_signoff.decision` | BPA-9 |
| Journal line status | `Open`, `Closed` | `hour_journal_line.status` | BPA-14, BPA-13 |
| Submission status | `Draft`, `Cancelled` (**Epic 2 adds more**) | `digital_timesheet.submission_status` | BPA-15; D7 |
| Assignment flag | `HoursLoadedNotRemoved` | `worker_assignment.flag` | BPA-13 |
| History change type | `Added`, `Replaced`, `Removed` | `worker_assignment_history.change_type` | BPA-13; D38 |
| Notification channel | `Email`, `InSystem` | `notification.channel` | BPA-16; D44 |

Approved drawing statuses are `IFC` and `As-Built` only (D10). Any other value on the event is rejected 400 `Unknown drawing status` (D60).

### 7.2 SOR comments (09 S17)

`COMMENT ON TABLE` on every table, plus a **column comment wherever a column's SOR differs from its table's**. The rule is mechanical: every column whose SOR **label** (§1.3 canonical list; notes after the label ignored) in §3–§6 differs from the table's own SOR gets a comment. The generator derives this from the SOR column; the CI test (09 S17) checks both. Tables needing column comments:

`project_job_code`, `activity`, `cbs_activity`, `material_reservation`, `cutting_sheet`, `lookahead_item`, `workpack`, `workpack_material`, `workpack_schedule`, `release_signoff`, `assignment_file`, `worker_assignment`, `worker_assignment_history`, `hour_journal_line`, `digital_timesheet`, `notification`, `app_user`, `audit_log`.

(`lookahead_item` stays because `design_dwg_ref` is Document Control under the §1.3 FK rule; `app_user` added — three SORs in one table, F15.)

### 7.3 Outcome vocabularies

Stored as the exact message string, because the result shows it verbatim (D49, D58). `outcome` is not `CHECK`-constrained (`wp_outcome` is, because it has a single value, B1): the lists are long, two placements rest on judgement, and a wrong `CHECK` would reject valid rows. Tests assert the strings.

**Row outcomes (`assignment_file_row.outcome`)**, by writer (B6):
- **Upload endpoint, at intake:** `Workpack number is required` · `Work Pack not found` · `Work Pack is not Released` · `Work Pack not ready for assignment yet` · `Not processed: Work Pack not ready; resend the file` · `Assignment still in progress; try again later` · `Replacement already in progress` (P2) · `Replacement could not be started; try again` (D75, ASSUMPTION) · `Already processed in an earlier upload` (D73, ASSUMPTION) · `Pending` (routed, awaiting validation)
- **`validate-worker-assignment` and `replace-worker-assignment`:** the rest of the list below.

Full list: `Pending` · `Assigned` · `Worker not in worker master data` · `Worker listed twice for this Work Pack` · `Workpack number is required` · `Badge No is required` · `Remarks can be at most 250 characters` · `Estimated hours is required` · `Estimated hours must be a number` · `Estimated hours must be greater than 0` · `Estimated hours can have at most 2 decimal places` · `Estimated hours cannot exceed 99,999.99` · `Work Pack not found` · `Work Pack is not Released` · `Work Pack not ready for assignment yet` · `Not processed: Work Pack not ready; resend the file` · `Assignment still in progress; try again later` · `Replacement already in progress` (P2, moved from file level) · `Hours loaded; not removed` (synthetic row, F1) · `Already processed in an earlier upload` (D73) · `Replacement could not be started; try again` (D75)

**Work Pack outcome (`assignment_file_row.wp_outcome`, B1):** `Replacement not applied: file has rejected rows` (per Work Pack, D71), written by `replace-worker-assignment`.

**File-level outcomes (`assignment_file.outcome`)**, written by the upload endpoint:
`File has no rows` · `File cannot be read` · `File layout not recognised` · `File already processed` (only when every Work Pack in the file was published before, D73)

`Replacement not applied: file has rejected rows` is written in `wp_outcome` on every row of the Work Pack whose replacement was not applied; other Work Packs in the same file are processed independently (D71, consistent with D33 rule 3).

Why `Workpack number is required` is an intake outcome: a row with no Workpack number reaches no instance, so a validator would never see it and it would stay `Pending` (B6).

---

## 8. `workpack.assignment_state` transitions (L10, D61)

`assignment_state` is **not** a process variable: no task headers, no input mappings. Each BPMN element that changes it carries `bpmn:documentation` naming the transition.

| From | To | Set by | Trigger | Source |
| --- | --- | --- | --- | --- |
| *(null)* | `AwaitingFile` | `generate-workpack-print` | the print is stored | D50, BPA-10 |
| `AwaitingFile` | `Assigning` | the upload endpoint | a first file is routed: compare-and-set `UPDATE … SET assignment_state = 'Assigning' WHERE assignment_state = 'AwaitingFile'`, commit, then correlate `AssignmentFileReceived` (C3). If nothing correlates, or on a technical error, revert to `AwaitingFile` (rows read the D62 text) | D61, BPA-12, **BPA-105** |
| `Assigning` | `AwaitingFile` | `validate-worker-assignment` | **every** row rejected (loop back, D5) | D61, BPA-22, **BPA-105** |
| `Assigning` | `Assigned` | `create-digital-timesheets` | time sheets created | D61, BPA-22, BPA-15 |
| `Assigned` | `Replacing` | the upload endpoint | a replacement file is uploaded: compare-and-set `UPDATE … SET assignment_state = 'Replacing' WHERE assignment_state = 'Assigned'`, commit, then correlate `AssignmentFileReplaced` (C3) | D61, BPA-13; B4, C3 |
| `Replacing` | `Assigned` | the upload endpoint | the correlate call starts no instance (a reassignment with the same key is still ending): revert, rows read `Replacement already in progress` (C3). On a technical error from the call, the same revert applies and the rows read `Replacement could not be started; try again` (**D75**, PO 29 Oct, wording ASSUMPTION) | B4, C3; D75 |
| `Replacing` | `Assigned` | `replace-worker-assignment` | **both** outcomes — applied and not applied | D61, BPA-13 |

**How the endpoint sends (B4, C3; PO 29 Oct).** Both messages are sent with Camunda's synchronous **correlate** call, not publish, so the endpoint knows whether an instance received the message. A Zeebe call cannot join the PostgreSQL transaction, so every state change is committed first and undone if nothing correlates. Correlate's "nothing correlated" response is not documented; BPA-25's seventh check records it, and the code is built against the observed response. D61 is unchanged: `replace-worker-assignment` still resets `Assigned` on both outcomes.

Gates on upload, per row's Work Pack, in this order:

| State | Result | Source |
| --- | --- | --- |
| any | if `(sha256, workpack_number)` is in `published_message`: `Already processed in an earlier upload` (or the file-level `File already processed` when every Work Pack is a duplicate) | D73, BPA-12 |
| *(null)*, Work Pack Released | `Work Pack not ready for assignment yet` | D50, BPA-12 |
| `AwaitingFile` | claim `published_message`, compare-and-set `Assigning` (BPA-105; if it fails the rows read `Assignment still in progress; try again later`), commit, correlate `AssignmentFileReceived`; if nothing correlates, revert to `AwaitingFile`, delete the claim and the rows read `Not processed: Work Pack not ready; resend the file` | D62, BPA-12; B3, C2 |
| `Assigning` | `Assignment still in progress; try again later` | D61, BPA-12, BPA-13 |
| `Assigned` | claim `published_message`, compare-and-set `Replacing`, commit, correlate `AssignmentFileReplaced`; on no instance, revert to `Assigned`, delete the claim, rows read `Replacement already in progress` | D61, BPA-13; B4, C2, C3 |
| `Replacing` | `Replacement already in progress` | **P2**, BPA-13 |

---

## 9. Items for the approvers — all decided

All items were decided on the PO call of 28 Oct 2026 (Faraz with Khitaba and Ahsan/Usama).

| # | Item | Decision |
| --- | --- | --- |
| Q-DM1 | Native `ENUM` vs `text` + `CHECK` | `text` + `CHECK` |
| Q-DM2 | `department`, `material`, `drawing` columns | As drafted (§3.5–§3.7) |
| Q-DM3 | `workpack.created_by` | Dropped (P4 / D69) |
| Q-DM4 | Missing uniqueness rules | `cbs_activity` unique by activity; others unconstrained / Epic 2. **Amended 29 Oct by N1 / D74:** `workpack_material` UNIQUE `(workpack_id, phase, material_ref)` (PO accepted) |
| Q-DM5 | Inactive worker in L8 | Seeded as an ordinary worker |
| Q-DM6 | D16 composite FK | Added, deferred |
| Q-DM7 | `supersededRevision` | Process variable only (P3 / D68) |
| Q-DM8 | `app_user` → `worker` FK | None |
| Q-DM9 | Audit columns | §1.2 |
| Q-DM10 | History FK to deleted assignment | No FK (F3) |
| Q-DM11 | `audit_log` and domain F | Out of scope |
| Q-DM12 | Message while `Replacing` | "Replacement already in progress" (P2 / D67) |
| Q-DM13 | Replacement not applied: scope | Per Work Pack (D71) |
| Q-DM14 | Duplicate files | Duplicate only if an earlier upload was routed; no unique constraint (D70, amends G10). **Refined 29 Oct by D73:** per `(sha256, workpackNumber)` (§5.1, §5.12) |
| Q-DM15 | Re-adding a removed Worker | Reopen line and time sheet (D72) |

**Approval review of v0.4, 29 Oct 2026: all decided.** Every finding (B1–B15, A1–A15, N1–N4, C1–C5) is decided and listed in §0 v0.5. The record is the Claude Project's `audits/data-model-v0.4-approval-2026-10-29.md`.

**Approval step (09 §4 item 3).** Faraz and Ahsan/Usama approve v0.5 by merging its PR (BPA-40); Usama then generates `V1__baseline_schema.sql` and `R__seed_reference_data.sql`. B2/B3/B4 rest on Camunda documentation until BPA-25 (checks 6 and 7) runs on the 8.10.1 stack.

---

## 10. Contradictions, stale sources and assumptions

### 10.1 Live contradictions between sources (recorded)

| Ref | What | Source A | Source B | Effect here |
| --- | --- | --- | --- | --- |
| **C17** | Worker key: **Badge No** vs Employee ID | FRD-5-2 §5.2.8–5.2.9; FRD-10-1 §10.1.3.3 | FRD-5-12 §5.12.5.1; FRD-7 §7.7 | `worker.employee_ref` holds the Badge No (D59). STAR question 8 open. |
| **C14** | Employee master: **myPeople** vs D365 HR | MOM-2026-10-01 p2/p4; C11 (PO, 23 Oct) | FRD-5-2; FRD-7 §7.7; HR/HSE/QC/procurement FRDs | Labelled myPeople. A reversal changes labels and the seed, not the shape. |
| **C13** | `activity.fac_crpo` SOR | P6: FRD-10 §10.3.2; FRD-21 §21.5.2 row 9 | D365-only: FRD-10 §10.8.1 | Labelled P6. |
| **C12 / D54** | Material reservation and master | legacy today (03-sor-matrix) | D365 F&O after cutover (FRD-7, FRD-6-1) | Labelled D365 F&O. |
| **C8c / P1** | WBS | D365 F&O PM: FRD-7 §7.7, FRD-22, FRD-5-7 | FMS: FRD-7 §7.4, §7.6 s1 | Labelled D365 F&O; FMS → D365 creation feed and D365 → FMS update flow recorded (P1). |
| **Resolved** | D33 rule 12 (`assignment_file` intake log) | 06 D58 once retired it | BPA-12, D49, D58 require the log | Resolved 28 Oct: 06 D58 corrected, rule 12 kept (ADR 0009). |
| **Resolved** | Duplicate file | G10, L20: unique `sha256` | D62, BPA-12: "resend the file" | Resolved by D70 (Q-DM14), refined per Work Pack by D73 (29 Oct). |

### 10.2 Stale or conflicting statements to correct

**Status 28 Oct:** every Jira and file correction in the two tables below was applied on 28 Oct (Jira BPA-6, 12, 15, 16; 00-context; 03-sor-matrix; 06 D44, D58, D61, D66–D69; 09 G7 and change log).

**Jira** (show as a table and wait for confirmation before editing):

| Item | Says | Should say | Why |
| --- | --- | --- | --- |
| BPA-12 AC, outline "Upload while an assignment is still in progress" | `Replacing` row → "Assignment still in progress; try again later" | Add a message column: `Assigning` → "Assignment still in progress; try again later"; `Replacing` → "Replacement already in progress" | P2 |
| BPA-12 BPMN Reference | "folder watcher outside the process" | "upload endpoint POST /api/v1/assignment-files outside the process (D58)" | D58 |
| BPA-15 AC, "The Work Pack is marked assigned (09 G7)" | Given assignment_state "AwaitingFile" | Given assignment_state "Assigning" (D61) | D61; a test generated from the old text seeds the wrong state |
| BPA-6 SOR Notes | workpack (… `created_by text (Camunda username, D63)` …) and the `created_by --` line | remove `created_by` from the workpack column list; the line reads "audit created_by holds the Camunda username (SOR Camunda identity, 09 S6, D63)" | P4 |
| BPA-16 SOR Notes | — | add: "supersededRevision is carried as a process variable from DrawingRevised to SendTask_NotifyRecipients; not stored (P3)" | P3 |

**Project and decision files:**

| File | Says | Should say | Owner |
| --- | --- | --- | --- |
| `00-context.md`, Slice | "starts a Work Pack from **Tasklist**" | from the **portal** (POST /api/v1/workpacks; 09 S2, S20; actor per D52 unchanged) | Faraz |
| `00-context.md`, In scope | "Worker assignment arrives as an Excel file in a **watched folder**" | uploaded in the portal (D58) | Faraz |
| `03-sor-matrix.md`, Mocks | location `db/migration/` | `backend/src/main/resources/db/migration/` (L1) | Faraz |
| `03-sor-matrix.md`, WBS row | — | add the P1 integration note | Faraz |
| `06`, D61 | "Upload while Assigning **or Replacing** → Assignment still in progress" | Assigning → that message; Replacing → "Replacement already in progress" (P2) | Khitaba |
| `06`, D58 and the "Superseded" paragraph | retire D33 rules 8, 11 and 12; keep "1–7, 9–10" | rule 12 (the `assignment_file` intake log) is **kept**; only rules 8 and 11 retire | Khitaba |
| `06`, D44 | `GET /api/v1/notifications?recipientId=` | `GET /api/v1/me/notifications` (BPA-16, 09 S6) | Khitaba |
| `06` | — | add D66–D69 for P1–P4 | Khitaba |
| `09`, G7 | enum `AwaitingFile, Assigned, Replacing` | add a change-log line: amended by D61 (adds `Assigning`) | Ahsan/Usama |

**Raised 29 Oct by the v0.5 review; all applied in Jira the same day after the PO confirmed the batch** (BPA-12 Description and SOR Notes; BPA-13 Description, SOR Notes and a new D75 scenario, `BPA13_replacementStartFailureReverts`):

| Item | Says | v0.5 says | Why |
| --- | --- | --- | --- |
| BPA-13 Description | "the upload endpoint sets Replacing in the same transaction as publishing AssignmentFileReplaced" | compare-and-set, commit, then correlate; revert when no instance starts | B4, C3. **PO to confirm the story edit**: comment 10409 said C3 needs no BPA-13 change, but its text describes the old mechanism |
| BPA-13 SOR Notes | "'Replacement not applied…' is a row outcome on the rows of the Work Pack" | held in `assignment_file_row.wp_outcome` | B1 (the ripple Ahsan named) |
| BPA-12 Description and SOR Notes | "publish AssignmentFileReceived (… TTL 0, message ID per G10)"; result columns without `wpOutcome` | correlate, not publish; result gains `wpOutcome` after `outcome` | C3, B1 |
| Message on a technical error from the correlate call (replacement path) | — | revert; rows read `Replacement could not be started; try again` | **Decided by the PO 29 Oct as D75** (wording ASSUMPTION); add to BPA-13 in the same Jira batch |

### 10.3 Assumptions this model carries

| What | Basis |
| --- | --- |
| `worker.agency_flag` field name and values | C11 (PO, 23 Oct); STAR question 7 open |
| `app_user.email` SOR = corporate email system | D19 |
| `worker.cost_centre_ref` carried by myPeople | D40 |
| D14 numeric rule (`> 0`, `<= 99,999.99`, 2 dp) | No FRD states a cap; applied to the input columns, **not** to `worker_assignment_history` |
| D15 Work Pack number format | FRD-7 §7.5.5 #13 says auto-generated; the format is ours |
| Synthetic result rows (F1), history uniqueness (§5.4), one email per recipient per revision recorded per Work Pack (§5.9), copied coding on time sheets (§5.7) | Derived from the story assertions they make pass |
| Valid rows of a Work Pack whose replacement is not applied keep `outcome` NULL (§5.2) | B1 detail (Ahsan); no source states it |
| Row outcome wording `Already processed in an earlier upload`; message `Material <ref> is listed twice for phase <phase>` | D73, D74 (PO approved; wording ASSUMPTION) |
| `bytea` audit form `sha256:<hex>`; `published_message.workpack_number` not an FK; flag never cleared by a story | §6.1, §5.12, §5.3 |
| At-most-once message send (a crash between commit and send) | B3 (Usama), accepted for the POC |
| Every column marked **(A)** in §3–§6 | Nullability or meaning not stated by any story |

---

## 11. Seed sizing

**L8 states exactly this:**

| Table | L8 |
| --- | --- |
| `department` | 3 |
| `project_job_code` | 2 |
| `activity` | ~10 |
| `drawing` | ~8, one with a superseded revision |
| `material` | ~10 |
| `lookahead_item` | 3 weeks per project |
| `worker` | ~12 — one agency, one inactive (no distinguishing column, Q-DM5), one in another department (**cannot be seeded as stated**: `worker` has no department column; recorded as ASSUMPTION that L8 meant a Worker who is not assigned to the department's Work Packs) |

**Seed versus test data (A6, A7, B8; Usama, 29 Oct).** Tests own their **scenario** data: each test inserts the rows and states its Gherkin needs (for example BPA-8 and BPA-16 need different revision states for DWG-130 and DWG-118, which one seed cannot hold). The seed holds only the **named reference rows** the stories' backgrounds use, so every test starts from the same master data:

| Kind | Named keys (from the stories' backgrounds) |
| --- | --- |
| Projects | PRJ-139 (Job Code JC-139, WBS 11031), PRJ-140 |
| Activities | A-2201 (FAC CRPO 139, Module, M-01, Piping, baseline 01–30 Nov 2026, 1200 units; CBS CBS-139-PIP-01), A-2299 (no plan data) |
| Departments | Fabrication, Painting |
| Drawings | DWG-118, DWG-119, DWG-121, DWG-130, DWG-140, DWG-141; DWG-999 must **not** exist |
| Materials, reservations, cutting sheets | MAT-PIPE-06, MAT-FLG-02, MAT-PLATE-12; TR-5531; CS-3310 |
| Workers | E1021 (Welder, Grade 3, STRP01), E1099 (Fitter, Grade 2, STRP01), E1150 (no cost centre), E2001 (agency); E9999 must **not** exist |

Values not listed here come from the stories' text when Usama generates the seed; a key missing from this table is added in the story's own PR (spec.md shared contracts).

**Derived from the Gherkin unhappy paths — ASSUMPTION, not L8:**

| Table | Rows | Which scenario needs it |
| --- | --- | --- |
| `wbs` | ≥ 2 | enough to reach the activities |
| `activity` | — | **one with no baseline dates or budgeted units** — BPA-6, A-2299 |
| `cbs_activity` | ≤ 1 per activity | **at least one activity with no CBS row** — BPA-15 |
| `drawing_revision` | ~10 | at least one `IFR`/`IFA`/`IFI` — BPA-8; **one drawing with no revision** — BPA-8; DWG-130 with latest `B` `IFC` — BPA-16 |
| `material_reservation` | partial | **at least one material with no reservation** — BPA-8 |
| `cutting_sheet` | partial | **at least one drawing with none** — BPA-10 |
| `lookahead_item` | — | **at least one drawing with no row** — BPA-11 |
| `worker` | — | **one with no `cost_centre_ref`** — BPA-15 (E1150) |
| `project_job_code` | the 2 of L8 | PRJ-139 and PRJ-140 (story backgrounds); no scope FK depends on them since v0.6 |

All values obviously fake (L8). `app_user` is **not** seeded here — `personas.yaml` is their only runtime writer (L2, 09 S22); tests write their own fixtures (B7).

---

## 12. Human gaps (POC measure)

1. **Four PO decisions were needed** (P1–P4) to close items the sources could not settle. P1 was recorded as an interpretation of a free-text answer and confirmed by the PO the same day.
2. **The author's first v0.3 draft introduced a defect.** F2 removed a rule as "unsourced" that BPA-8 states. The author had read BPA-12, 13, 15, 16, 6 and 22 but not BPA-8 before "fixing" it. The fresh-context QA pass caught it, together with 3 High and 9 Medium further defects (F10–F17, Q-DM14, Q-DM15), two of which would have failed BPA-11 and BPA-23 tests. **Rule confirmed again: never let the author be the only reviewer of a spec at this density, and read every story a change touches before calling something unsourced.**
3. **One planned fix was withdrawn before writing**: relabelling `worker_id` FKs as "POC database" would have contradicted BPA-14, BPA-15 and BPA-22 (F7).
4. **C17 is still unanswered by STAR.** No tool closes it; Faraz has to get an answer.
5. **Source coverage**: FRD-3, FRD-23 scans and the image-only tables in FRD-10 §10.11, FRD-21 §21.5.2.2, FRD-22 §22.5.x are still unread. None is needed for Epic 1.
6. **Second-pass review** of v0.3: done by a fresh-context reviewer against Jira (BPA-6 to 16, 22, 23, 26), 03, 04, 06 and 09. All 3 High findings were verified by the author against the stories before being applied. Five "unconfirmed" reviewer points were applied where cheap (§5.2 name join, §5.4 unchanged hours, §5.9 dedupe, §5.10 upsert, §11 seed projects).
7. **Third review (v0.4 approval, 29 Oct)** found a blocker (B1) that a scenario added on the PO call of 28 Oct (D71) had introduced. **Rule: re-review the model after every story edit made during an approval call.**
8. **A review recommendation was itself wrong.** The brief proposed a per-file `published` boolean (B3); Usama showed one file can carry several Work Packs (D33 rule 3), so the guard became `published_message`. Then checking Usama's design against the stories found that it broke two BPA-12 resend scenarios (C2), fixed by deleting the claim on failure. Each layer of review caught something the previous one missed.
9. **Decisions spread across sessions.** Ahsan and Usama decided B1 independently in separate sessions; Khitaba's answers arrived in Teams in pieces and were only readable after a search lag; Usama's copy of the brief predated Khitaba's answers. The Project brief was the one place the record was merged.
10. **Runtime facts still unverified.** B2, B4 and C3 rest on Camunda documentation; BPA-25 checks 6 and 7 must run on the 8.10.1 stack (a hands-on step for Ahsan/Usama).

---

## 13. Epic 2 additions (v0.7, delivered as V2)

Merged from the delta rev. 2 of 11 Nov 2026 (`intent/BPA-4-timesheet-to-progress/data-model-v0.7-delta.md`) by BPA-48. SORs approved by Khitaba for the PO and DDL approved by Ahsan, 11 Nov 2026 (BPA-48 comment 10530). Delivered as `V2__epic2_timesheet_to_progress.sql`; `V1__baseline_schema.sql` is frozen (Q-DM21, Ahsan, 11 Nov 2026; ADR 0010 amendment). Seed rows are in `R__seed_reference_data.sql`, except `user_project`, which the S22 persona sync writes (it has a foreign key to `app_user`). Only changes are listed; everything in §1 to §12 stays. Conventions, audit columns (§1.2), SOR labels (§1.3) and markers (§1.4) are as above: **(A)** = ASSUMPTION; **worker-checked** = enforced by a job worker or the API, not the database. Every new table carries the four audit columns, not repeated below.

**Not in V2 (parked):** `hours_approval` and `hours_submission.approval_route` (BPA-71, D2); `cbs_reopen_request` (BPA-70, F7); no `line-manager`, `hr-manager` or `pcon-manager` user.

### 13.0 Summary

| Change | Tables | Count |
| --- | --- | --- |
| Changed | `digital_timesheet_line` (status, links, unique key); `worker` (six HR fields). `workpack` is unchanged: In Progress and Completed are already in its status enum | 2 |
| New, Hours (D) | `hours_submission`, `hours_decision`, `timesheet_file`, `timesheet_file_row`, `hours_month_lock` | 5 |
| New, Progress (H, new domain) | `progress_period`, `fms_hours_export`, `completion_report`, `completion_report_row`, `workpack_progress`, `progress_retraction`, `activity_progress`, `cbs_manhour_snapshot` | 8 |
| New, Cost reference copies (A) | `cbs_forecast`, `cbs_actual_cost`, `cbs_block` | 3 |
| New, Alerts (E) | `variance_alert` | 1 |
| New, Review (H) | `cbs_review` | 1 |
| New, Access scope and leave | `user_project`, `worker_leave` | 2 |
| Total | 30 → 50 tables | +20 |

### 13.1 Changed: `digital_timesheet_line` (§5.8)

v0.6 left grain and uniqueness to Epic 2 (Q-DM4). Epic 1 creates no rows; BPA-13 tests seed rows.

| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `status` (new) | text | NOT NULL | DEFAULT `'Draft'`; CHECK IN (`Draft`, `Submitted`, `Approved`, `Returned`, `Rejected`) | POC database | E2-D7; FRD-5-12 §5.12.5.2 #10 |
| `hours_submission_id` (new) | uuid | NULL | FK → `hours_submission(id)`; set at send, kept after a decision | POC database | E2-05 |
| `entry_source` (new) | text | NOT NULL | DEFAULT `'Form'`; CHECK IN (`Form`, `Upload`) | POC database | E2-D3 |
| `timesheet_file_id` (new) | uuid | NULL | FK → `timesheet_file(id)`; set when `entry_source = 'Upload'` | POC database | E2-03b |
| `remarks` (new) | text | NULL | CHECK (char_length(remarks) <= 250) **(A)**, same limit as D59 | POC database | FRD-5-12 §5.12.5.2 #9 (comments) |
| `exported_at` (new) | timestamptz | NULL | set when the line goes into an FMS hours file | POC database | E2-08 |
| `fms_hours_export_id` (new) | uuid | NULL | FK → `fms_hours_export(id)` | POC database | E2-08 |
| `hours` (changed) | numeric(7,2) | NOT NULL | add CHECK (`hours >= 0`); **worker-checked** `> 0`, 2 dp, daily ≤ 16 (E2-D6), phase budget (E2-D5) | POC database | FRD-7 §7.7.1; E2-D6 |
| table | | | **UNIQUE INDEX (digital_timesheet_id, work_date, phase) WHERE status <> 'Rejected'** | | E2-D4 (one line per Worker, date, phase); a Rejected line does not hold the key (E2-06 c, epic spec A5). **Departs from the plain UNIQUE of delta rev. 2:** BPA-48 plan, Resolutions, Q5 |

- `hours >= 0` in the database, not `> 0`: BPA-13 tests may seed 0-hour lines to test "no hours loaded" (D36). Entry is checked `> 0`.
- Existing seeded test rows take `status = 'Draft'` from the default.
- **Where the line rules are enforced (BPA-50).** The API (`HourLineService`; only the write, its audit rows and the status move run in a transaction, the checks and the decision before it) checks, in this order: time sheet found, Cancelled, editable status (Draft or Returned; a Draft line in a cut-off week is also closed), remarks, hours above 0, at most 2 decimals, reported completion 0 to 100, no future date, week not cut off (a `progress_period` row exists for the Thursday on or after the date), phase on the Work Pack, Worker assigned and not flagged `HoursLoadedNotRemoved`, no non-Rejected line for the Worker, date and phase, then `Decision_HoursWithinBudget` through Camunda. The database backs up remarks (250), hours (`>= 0`), reported completion (0 to 100) and the one-line rule (the partial unique index). The first saved line moves the Work Pack Released to In Progress in the same transaction as the insert. Two saves at the same moment can both pass the daily and phase limits (their sums are read before the transaction); only the one-line rule has a database backstop (POC, accepted). PUT replaces hours, remarks and reported completion: a body without the last two clears them. Every business column change is audited (§6.1); a delete audits each column with a null new value (ASSUMPTION).
- **The same decision at send time (BPA-51).** When the Supervisor completes `UserTask_BookHours`, `PrepareHoursSubmissionWorker` (job `prepare-hours-submission`) builds `lineChecks` from the Work Pack's Draft and Returned lines (the totals of lines not Rejected, which already include the saved line; `dailyHoursLimit` from `app.daily-hours-limit`) and `BusinessRuleTask_CheckHoursWithinBudget` evaluates each one. A Blocked line returns the instance to `UserTask_BookHours` through `Flow_HoursBlocked`; the task API shows each distinct Blocked message (the save-time texts, built by the same functions) as `validationMessages`; the lines stay Draft. With no Draft or Returned line the worker throws `HOURS_INVALID` ("No Draft or Returned hours to send for <WP>", ASSUMPTION). Sending an Allowed set continues to `ServiceTask_SubmitHours`, which no story has built yet.
- Lines of a Cancelled time sheet (BPA-13, D7) cannot be added: **worker-checked** "Time sheet for <badge> on <WP> is Cancelled".
- Line editable only while `Draft` or `Returned` and its week is not cut off (E2-D15): **worker-checked**.
- "Hours loaded" (D36, E2-D17) is unchanged: any line with `hours > 0`, any status.

### 13.1A Changed: `worker` (§5.x, reference copy)

Six HR fields from FRD-5-2 §5.2.6.2 Employee Records (BPA-48 item 10; comment 10518; PO decision,
Khitaba for the PO, 11 Nov 2026). Read-only seeded copy, synthetic values. Badge No stays the key (D59).
Existing columns already cover Name (§5.2.6.2.2), Position (**`role`**, corrected 2 Dec 2026, BPA-139, Khitaba to confirm: the seed and the templates show the trade; `designation` holds the grade; §5.2.6.2.4) and Cost Center
(§5.2.6.2.8). SOR per column: myPeople (C11); FRD-5-2 names D365 HR, recorded as C14. Personal, passport,
family, bank, salary, contract and medical fields stay out of the POC.

| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `employee_id` (new) | text | NOT NULL | UNIQUE **(A, Q-DM22)**; separate from Badge No (`employee_ref`) | myPeople | FRD-5-2 §5.2.6.2.1 |
| `department_ref` (new) | text | NULL | | myPeople | FRD-5-2 §5.2.6.2.5 |
| `employee_category` (new) | text | NULL | CHECK IN (`Staff`, `Worker`, `Contractor`) | myPeople | FRD-5-2 §5.2.6.2.6 |
| `work_location` (new) | text | NULL | | myPeople | FRD-5-2 §5.2.6.2.7 |
| `grade` (new) | text | NULL | | myPeople | FRD-5-2 §5.2.6.2.9 |
| `aramco_id` (new) | text | NULL | "if applicable" | myPeople | FRD-5-2 §5.2.6.2.17 |

- Badge No is the existing `worker.employee_ref` column (UNIQUE in V1); it stays the key.
- V2 adds `employee_id` in three steps so existing rows stay valid: add it NULL; fill existing rows with
  `'EMP-' || employee_ref`; then `SET NOT NULL`. The repeatable seed (`R__`, runs after V2) then sets the
  named synthetic values **(A: synthetic, marked in the seed header)**.
- Column comments carry the myPeople SOR (S17).

### 13.2 New: Hours domain (D)

#### 13.2.1 `hours_submission`
One send of a Work Pack's lines by the Supervisor; holds the approval stage.

| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `workpack_id` | uuid | NOT NULL | FK → `workpack(id)` | POC database | E2-05 |
| `process_instance_key` | bigint | NOT NULL | part of UNIQUE (process_instance_key, round_no) — re-run key | POC database | 09 S7 pattern |
| `round_no` | integer | NOT NULL | CHECK (> 0); booking round within the instance | POC database | E2-05 |
| `submitted_by` | text | NOT NULL | Camunda username | Camunda identity | D63 |
| `submitted_at` | timestamptz | NOT NULL | | POC database | |
| `stage` | text | NOT NULL | CHECK IN (`Timekeeper`, `ProductionSupervisor`, `Ppc`, `Closed`) | POC database | E2-D2 |
| `outcome` | text | NULL | CHECK IN (`Approved`, `Returned`, `Rejected`); NULL until Closed; CHECK (stage = 'Closed') = (outcome IS NOT NULL) | POC database | E2-D2 |

SOR reason: approval record of the POC workflow (real equivalent: D365 timesheet approval workflow, FRD-5-12 §5.12.5.5).

As built by BPA-53 (`submit-hours`, `record-hours-decision` step Timekeeper): `round_no` = 1 + the instance's Closed submissions, so a retried send finds the same open row (ON CONFLICT DO NOTHING); the send moves the Work Pack's Draft and Returned lines to Submitted and links them. A Validated decision moves the stage to `ProductionSupervisor`; a Returned decision returns the lines to `Returned` and closes the submission (`Closed`, outcome `Returned`). While a submission is at `Timekeeper`, `ProductionSupervisor` or `Ppc`, the Work Pack's hours are in approval and no new line can be booked (409). **ASSUMPTION:** a new send happens only after the previous round is Closed; BPA-56 and BPA-57 must close the later stages. BPA-56: Returned and Rejected both close the round, so the next send takes `round_no` + 1; Approved (stage `Ppc`) keeps the Work Pack in approval until BPA-57.

#### 13.2.2 `hours_decision`
One row per decision at a step; history of returns and rejections.

| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `hours_submission_id` | uuid | NOT NULL | FK → `hours_submission(id)` | POC database | |
| `step` | text | NOT NULL | CHECK IN (`Timekeeper`, `ProductionSupervisor`, `Ppc`) | POC database | E2-D2 |
| `decision` | text | NOT NULL | CHECK IN (`Validated`, `Approved`, `Returned`, `Rejected`); `Validated` only at Timekeeper; `Rejected` not at Timekeeper | POC database | E2-D2 |
| `reason` | text | NULL | CHECK (decision IN ('Validated','Approved') OR btrim(coalesce(reason,'')) <> '') | POC database | as BPA-9 D3 pattern |
| `task_key` | bigint | NOT NULL | UNIQUE — re-run key | POC database | 09 S7; D65 |
| `decided_by` | text | NOT NULL | Camunda username | Camunda identity | D63 |
| `decided_at` | timestamptz | NOT NULL | | POC database | |

Segregation of duties (FRD-21 §21.8.1 spirit; **(A)** for hours): `decided_by` at Production Supervisor and PPC must differ from `submitted_by`: **worker-checked**. With one test user per group this always holds; the check is still coded.

As built by BPA-53: the Timekeeper's decision is written once per user task (`task_key`). A Timekeeper amendment of a sent line's hours is not a decision; it changes `digital_timesheet_line.hours` and writes `audit_log` rows for `hours` and for the reason under column name `amend_reason` (**ASSUMPTION**: no column holds the reason; a V3 column or table only if the Product Owner asks).

As built by BPA-56: `record-hours-decision` step ProductionSupervisor writes Approved (stage `Ppc`, lines stay Submitted), Returned (lines `Returned`, `Closed`/Returned) or Rejected (lines `Rejected`, `Closed`/Rejected); every stage change is guarded by the current stage, so a decision for a submission at another stage writes nothing and fails the job. Segregation of duties is checked twice: in the task API before the task completes (403, task stays open) and in the worker (job fails with no retries); the text "Segregation of duties: <user> sent these hours and cannot decide on them" and the 403 are **ASSUMPTIONS**. A Rejected line keeps its `hours_submission_id` (round history) and is never resent; a new line for the same Worker, date and phase is allowed by the partial unique index.

As built by BPA-57: `record-hours-decision` step Ppc writes Approved (lines `Approved`, final: the line rules of BPA-50 and BPA-53 refuse any change, delete or amend; submission `Closed`/Approved, so the Work Pack leaves "in approval" and the Supervisor books the next round, `round_no` + 1), Returned or Rejected (as BPA-56). The Ppc decider must be neither the sender (403, BPA-56's text) nor the `decided_by` of a decision of the same submission at another step, the Timekeeper's included (409 "You already decided these hours at an earlier step"; **ASSUMPTION**, as BPA-56): checked in the task API before the task completes and again in the worker. The decisions of the same step are not counted, so a retried job finds its own decision instead of refusing it.

#### 13.2.3 `timesheet_file` and `timesheet_file_row` (bulk upload, E2-03b)
Same pattern as `assignment_file` / `assignment_file_row` (D49, ADR 0009): raw, nullable input columns so invalid rows can be logged.

`timesheet_file`: `id`; `file_name` text NOT NULL; `sha256` text NOT NULL (indexed, not unique); `uploaded_by` text NOT NULL (Camunda identity); `received_at` timestamptz NOT NULL; `outcome` text NULL (file-level: `File has no rows`, `File cannot be read`, `File layout not recognised`). SOR: POC database (intake log).

`timesheet_file_row`: `id`; `timesheet_file_id` uuid NOT NULL FK; `row_number` integer NOT NULL; `workpack_number` text NULL; `badge_no` text NULL; `work_date_raw` text NULL; `phase_raw` text NULL; `hours_raw` text NULL; `remarks` text NULL (unbounded, so 251 chars can be rejected); `outcome` text NOT NULL; `timesheet_line_id` uuid NULL FK → `digital_timesheet_line(id)` (set when saved). SOR: POC database.

Row outcomes (exact strings; wording **(A)**; final list in E2-03b): `Saved` · `Workpack number is required` · `Work Pack not found` · `Badge No is required` · `Worker not assigned to this Work Pack` · `Time sheet is Cancelled` · `Work date is required` · `Work date is not a valid date` · `Work date cannot be in the future` · `Week ending <date> is closed` · `Phase is required` · `Phase <phase> is not on this Work Pack` · `Hours is required` · `Hours must be a number` · `Hours must be greater than 0` · `Hours can have at most 2 decimal places` · `Worker <badge> would exceed 16 hours on <date>` · `Phase <phase> budget of <budget> h would be exceeded` · `Hours already booked for <badge> on <date> for phase <phase>` · `Remarks can be at most 250 characters` · `Line is not editable (status <status>)`.

**As built in BPA-52 (E2-03b).** A row is checked in this order: the five required columns (`Workpack number is required`, `Badge No is required`, `Work date is required`, `Phase is required`, `Hours is required`), a date (dd/mm/yyyy) and a number that parse (`Work date is not a valid date`, `Hours must be a number`), the Work Pack (`Work Pack not found`), the Worker's time sheet on it, assigned and not flagged `HoursLoadedNotRemoved` (`Worker not assigned to this Work Pack`), a Cancelled time sheet (`Time sheet is Cancelled`), the Work Pack's hours not being in approval (`Hours for <WP> are in approval; book them after the decision`; ASSUMPTION: an `hours_submission` of the Work Pack at stage Timekeeper, ProductionSupervisor or Ppc, which BPA-53 will write), and then **the form's own rules** (`HourLineService.add`: BPA-50's line rules and BPA-51's daily and phase checks, so the last texts above are the form's, with `app.daily-hours-limit`). A saved row keeps its line's id in `timesheet_line_id`, the line has `entry_source = 'Upload'` and `timesheet_file_id`. File-level outcomes: `File cannot be read` (also an extension that is not .xlsx or .csv), `File layout not recognised` (a required header missing), `File has no rows`, and `File has too many rows` (more than 5000 rows; ASSUMPTION, as the assignment file). A `.csv` is comma separated, UTF-8, header row, RFC 4180 quoting (ASSUMPTION).

### 13.3 New domain H: Progress

#### 13.3.1 `progress_period`
| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `week_ending` | date | NOT NULL | UNIQUE; Asia/Riyadh date of the cut-off | POC database | E2-D15; FRD-21 §21.9.1 |
| `cut_off_at` | timestamptz | NOT NULL | | POC database | |
| `status` | text | NOT NULL | CHECK IN (`CutOff`, `Locked`, `Reopened`) (`Reopened` by V9, BPA-83) | POC database | E2-16 |
| `locked_at` | timestamptz | NULL | | POC database | |
| `week_approved_by` | text | NULL | Camunda username | Camunda identity | E2-19; FRD-21 §21.7 |
| `week_approved_at` | timestamptz | NULL | | POC database | E2-19 |
| `week_decision_reason` | text | NULL | last "changes requested" reason | POC database | E2-19 |
| `reopened_by` | text | NULL | Camunda username of the latest reopen (BPA-83, V9) | POC database | decision 12 Nov 2026; FRD-21 §21.7, FRD-10 §10.10 |
| `reopened_at` | timestamptz | NULL | | POC database | BPA-83 |
| `reopen_reason` | text | NULL | CHECK: when `status` = `Reopened` the three `reopened_*` columns are set and the reason is not blank (`progress_period_reopen_check`) | POC database | BPA-83 |
| `process_instance_key` | bigint | NOT NULL | UNIQUE — re-run key | POC database | 09 S7 |
SOR reason: PMS weekly reporting period (real: D365 PMS, FRD-21); simulated.

#### 13.3.2 `fms_hours_export`
`id`; `progress_period_id` uuid NOT NULL FK (not unique on its own: the key is (`progress_period_id`, `period_month`), Addendum 2); `file` bytea NOT NULL; `sha256` text NOT NULL; `row_count` integer NOT NULL CHECK (>= 0); `generated_at` timestamptz NOT NULL; `sent_by` text NULL (Camunda identity; set when PPC completes UserTask_SendHoursToFms); `sent_at` timestamptz NULL. SOR: POC database (record of the file handed to FMS; FRD-22 §22.8 FMS → D365 flow is the reverse direction, out of scope). A week with no approved lines still gets a file with headers only (**(A)**).

**As built by BPA-58 (E2-08).** `OpenProgressPeriodWorker` (`open-progress-period`, re-run key the process instance key) opens the period: `week_ending` is the latest Thursday on or before the business date when the job runs (Asia/Riyadh; the timer passes no date, **ASSUMPTION**), `cut_off_at` that Thursday 23:59 in the zone, status `CutOff`. A second instance for a week that already has a period fails with no retries ("Week ending <d MMM yyyy> already has a progress period", **ASSUMPTION** text) and creates nothing. `GenerateFmsHoursFileWorker` (`generate-fms-hours-file`, re-run key the progress period) selects, in one transaction, every `digital_timesheet_line` that is `Approved`, has no `fms_hours_export_id` and a `work_date` on or before the week ending (the date bound is an **ASSUMPTION**, so a line from the open week waits for its own cut-off), writes one file per calendar month of the work dates (`period_month` = the first of the month; a week with no line gets one headers-only file for the month of the week ending, **ASSUMPTION**), stores it with `sha256` and `row_count`, and stamps the lines. Cost Centre is `worker.cost_centre_ref` (the Worker's own, **ASSUMPTION**; the time sheet's copy is not used), CBS is `digital_timesheet.cbs_code_ref`, both blank when null (D40); CBS Cost Centre is `workpack.department_ref`; Employment Type is `agency_flag` (Direct/Agency). `UserTask_SendHoursToFms` is one task per instance: `fmsHandOffs` holds one `{fmsHoursExportId, outcome, reason}` per file, and `RecordFmsHandOffWorker` (`record-fms-hand-off`, added after the task, plan Q7) writes `sent_by` and `sent_at` for "Sent to FMS", or `fms_rejected_at`, `fms_rejected_reason` (at most 250 characters) and releases that file's lines (`exported_at` and `fms_hours_export_id` cleared) for "Rejected by FMS"; a file that already has an outcome is left as it is. The download `GET /api/v1/fms-hours-exports/{id}/file` (ppc-team only) returns the stored bytes every time.

**As built by BPA-66 (E2-19).** `UserTask_ApproveWeeklyProgress` (project-manager) takes `weekDecision` (Approved or ChangesRequested) and, for ChangesRequested, `weekChangeTarget` (Progress or CostReview) and `weekDecisionReason`. The task API refuses with 400 "Reason is required" (the story's), "Decision is required", "Decision must be Approved or ChangesRequested", "Target is required" and "Target <x> is not allowed" (**ASSUMPTION** texts), and with 409 "You cannot approve a week whose progress you approved" (the story's) when the user approved the % of any Work Pack of the week (`workpack_progress.approved_by`; Approved only, a send-back by that user is allowed, **ASSUMPTION**). The new `ServiceTask_RecordWeekDecision` (`record-week-decision`, plan Q1; `RecordWeekDecisionWorker`, `WeekDecisionService`) then writes, with the period row locked (`SELECT ... FOR UPDATE`): **Approved** → `week_approved_by` = `completedBy` and `week_approved_at` = now from the injected clock (the same approver again writes nothing and keeps the first time); **ChangesRequested** → `week_decision_reason` = the latest reason (trimmed), with no write to the two "approved" columns. Every changed column is one `audit_log` row (`username`, `changed_at`, old and new value), which is the history of each reason with who and when (plan Q4); the target is not stored, only in Camunda history. A Locked week and a refused decision fail the job with no retries ("Week ending <d MMM yyyy> is locked", **ASSUMPTION**); the 409 is checked again in the worker (the backstop). `weekDecision`, `weekChangeTarget` and `weekDecisionReason` are on the read allow-list of `UserTask_ApproveCompletion` and `UserTask_ReviewActualManhours`, which show "Week sent back: <reason>" for a Progress and a Cost review send-back respectively. After a Progress send-back the progress check, Earned man-hours (the week's `activity_progress` rows replaced) and the variance check run again; the man-hour alert is once per period (V5) and, from BPA-66, the weekly cost alert is once per period, CBS, recipient and channel too (`VarianceAlertRepository.existsCostInPeriod`), so a re-run on a later day sends nothing more; the daily close check keeps BPA-65's once per day. `GET /api/v1/progress-periods/{weekEnding}/earned-manhours` is opened to project-manager, and `WorkpackProgressRow.unsentLines` lists, for a Work Pack whose approved % is exactly 100, its time sheet lines still `Draft` or `Returned` (information only, no date bound, **ASSUMPTION**; BPA-67 rule (c)). Nothing here changes the schema.

**As built by BPA-83 (E2).** `V9__progress_period_reopen.sql` adds `Reopened` to the status CHECK and `reopened_by`, `reopened_at` and `reopen_reason` (SOR POC database, decision 12 Nov 2026; Ahsan approved the DDL on 25 Nov 2026). `POST /api/v1/progress-periods/{weekEnding}/reopen` `{ reason }` (project-manager only) works only when `bpa.progress.allow-reopen` is true (default false; C-E3-3). The checks, in order: the setting (409 "Reopening a locked week is not allowed"), the week (404), the reason (400 "Enter a reason to reopen the week"), the status, which must be Locked (409 "Week ending <d MMM yyyy> is not locked", **ASSUMPTION**). Then, in one transaction with the row held, the message `WeekReopened` (a message start event of `Process_PPC_WeeklyProgressPeriod`, correlation key the week ending) starts a new instance at `Gateway_MergeApproval` with `progressPeriodId` and `weekEnding`, and the period becomes `Reopened`, linked to that instance (`process_instance_key`), with the reopen columns set and `week_approved_by/at` cleared (**ASSUMPTION**; the old values stay in `audit_log`). One `audit_log` row per changed column, exactly one of them `reopen_reason`. The week goes through the normal approval, BPA-67's lock step locks it again (its `locked_at` audit row now carries the previous time), and Earned man-hours are recalculated by the new pass (BPA-62's update in place). Every writer's "is locked" guard already lets a Reopened week through; BPA-60 keeps the next week waiting ("Week ending <d MMM yyyy> must be locked first") until the week is Locked again. Not changed: hours entry stays closed for the week, a Work Pack already Completed stays Completed, a later Locked week is not recalculated. The certificate behaviour (Epic 3, BPA-84) is not built; BPA-84's `ProgressPeriodLocked` would be published again on the re-lock.
**As built by BPA-67 (E2-16).** `ServiceTask_CompleteWorkPacks` (`complete-workpacks`; `CompleteWorkPacksWorker`, `WorkPackCompletionService`) runs after the Project Manager approves the week. In one transaction, with the period row held (`ProgressPeriodRepository.requireOpen`, `SELECT ... FOR UPDATE`), every Work Pack whose `workpack_progress.approved_pct` for the week is exactly 100 becomes `workpack.status = 'Completed'` (99.99 stays In Progress), with one `audit_log` row each and `updated_by` = `bpa-service`; a Work Pack that is Completed already is not written again. Then, for each of them, the message `WorkPackCompleted` (correlation key and message id the Work Pack number, time to live P7D, **ASSUMPTION**, ADR 0008) ends its `Process_PPC_TimesheetToProgress` instance through `BoundaryEvent_WorkPackCompleted`; `published_message` (the message name in `sha256`) is the guard, a publish that Camunda answers with 409 `ALREADY_EXISTS` counts as done. `ServiceTask_LockProgressPeriod` (`lock-progress-period`; `LockProgressPeriodWorker`, `ProgressLockService`) then sets `progress_period.status` Locked and `locked_at` (two `audit_log` rows; a Locked period is not written again). `EndEvent_PeriodLocked` is unchanged (BPA-84 changes it). From then on **every writer of the week's rows** refuses with "Week ending <d MMM yyyy> is locked", through one guard that takes the period row `FOR UPDATE` inside its own transaction: the approved % (BPA-60), `reported_pct` (BPA-59's read step) and `rule_result` (BPA-61), Earned man-hours (BPA-62), the retraction decision (BPA-63), the CBS review (BPA-64) and the week decision (BPA-66); the last two guards on `reported_pct` and `rule_result` are new. **Hours:** a line of a Completed Work Pack cannot be added, changed, deleted or amended (409 "Work Pack <WP> is Completed"; upload rows get it as their outcome; changing, deleting and amending are **ASSUMPTION**), and a line dated in a month BPA-64's `MonthLockJob` has locked (`hours_month_lock`) cannot be added, changed, deleted or amended (400 "Hours for <MMMM yyyy> are locked"; amend is **ASSUMPTION**), and the send leaves such a line out (it stays Draft or Returned, never sent, and never blocks the valid lines; when only such lines are left the send step returns to Book hours with that text; review decision, Ahsan 22 Nov 2026). A **Validated** or **Approved** decision on a submission with a line in a locked month is refused by the task API (409, the same text; Returned and Rejected stay allowed, **ASSUMPTION**). A Returned line of a cut-off week can still be corrected and sent again (BPA-50, BPA-53; no new code). Nothing here changes the schema.

#### 13.3.3 `completion_report` and `completion_report_row`
`completion_report`: `id`; `progress_period_id` uuid NOT NULL FK; `file_name`, `sha256`, `uploaded_by`, `received_at`; `outcome` text NULL. Several uploads per period allowed (re-upload after REPORT_INVALID); the latest accepted one is used **(A)**.
`completion_report_row`: `id`; `completion_report_id` FK; `row_number`; `workpack_number` text NULL (raw); `completion_pct_raw` text NULL; `actual_hours_raw` text NULL; `outcome` text NOT NULL.
SOR: the **values** are FMS's (completion report, FRD-21 §21.5.4, FRD-22 §22.6.2 s5); the rows are the POC's intake log. Column labels: raw columns `FMS`; `outcome` `POC database`. Layout **(A)** until E2-17.

**As built by BPA-59 (E2-09).** `V3__completion_row_source_raw.sql` adds `completion_report_row.source_raw` (SOR FMS, the Source cell as written, NULL when empty) and makes `source` nullable: `source` is set only for `FMS` or `PMS`, so a row with a blank or unknown Source is logged as written and keeps its outcome (plan Q1). The upload `POST /api/v1/completion-reports` names the open `UserTask_UploadCompletionReport` (`taskKey`, **ASSUMPTION**); the task's instance gives the `progress_period` (decision (d): the report has no week column). It logs the file (`completion_report`, `outcome` NULL) and every row raw with its outcome, in file order and one transaction; nothing is applied to `workpack_progress` yet, so several uploads into one task are allowed. Row outcomes are in `templates/README.md`; the order of the checks and the texts not in Jira are **ASSUMPTIONs** (plan Q9, Q11): a duplicate is any row after an earlier one for the same Work Pack, whatever that row's outcome. Completing the task sends `completionReportId`; the task API refuses a report of another week (400 "Completion report is not for this week", **ASSUMPTION**). `ReadCompletionReportWorker` (`read-completion-report`, re-run key the report's own `outcome`) decides it once: with no `Read` row the report is `Invalid` and the worker throws REPORT_INVALID with "No usable rows in the completion report"; otherwise it is `Accepted`, each `Read` row sets `workpack_progress.reported_pct` for the week (SOR FMS; the row is created when the Work Pack has none yet; `approved_pct`, `previous_pct` and the rule result are not touched), and a Work Pack of the week that is not in the report has its `reported_pct` set to NULL while it has no `approved_pct` (the latest accepted report wins, Q-DM20; **ASSUMPTION**, plan Q10). The Actual hours stay in `actual_hours_raw` only (plan Q5); BPA-60 reads them from there.

#### 13.3.4 `workpack_progress`
| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `workpack_id` | uuid | NOT NULL | FK; part of UNIQUE (workpack_id, progress_period_id) | POC database | |
| `progress_period_id` | uuid | NOT NULL | FK | POC database | |
| `reported_pct` | numeric(5,2) | NULL | from the completion report | FMS | FRD-21 §21.6 s3 |
| `approved_pct` | numeric(5,2) | NULL | CHECK (approved_pct BETWEEN 0 AND 100); set by PPC | POC database (real: D365 PMS) | FRD-21 §21.6 s4; E2-D12 |
| `previous_pct` | numeric(5,2) | NOT NULL | DEFAULT 0; last locked week's approved % | POC database | E2-D12 |
| `rule_result` | text | NULL | CHECK IN (`Accepted`, `Blocked`, `NeedsRetraction`) | POC database | Decision_ProgressRule |
| `approved_by` | text | NULL | Camunda username | Camunda identity | |
| `approved_at` | timestamptz | NULL | | POC database | |
Rows of a Locked period never change (FRD-21 §21.9.1): **worker-checked**.

**As built by BPA-60 (E2-10).** `GET /api/v1/progress-periods/{weekEnding}/workpacks` (ppc-team, project-manager; 404 "Week not found", **ASSUMPTION** text) gives the rows of the Approve completion % screen; nothing derived is stored. A row is every In Progress Work Pack plus any Work Pack that already has a `workpack_progress` row for the week (**ASSUMPTION**, plan Q4; no project scope until BPA-76 to BPA-79). `reported_pct` NULL means "No report row" (D6): the row starts from the last locked %. The last locked % is `approved_pct` of the Work Pack in the latest `Locked` period before the week, else 0 (decision (c)). The hours-based % is the Work Pack's **Approved** lines dated on or before the week ending divided by the sum of its `workpack_phase.manhours`, times 100, 2 decimals half-up, absent when the budget is 0 (**ASSUMPTION**, plan Q1). "Reported by production" is the latest non-null `digital_timesheet_line.reported_completion_pct` on a line that is not Rejected and dated on or before the week ending (**ASSUMPTION**, Q12). FMS actual hours are the `actual_hours_raw` of the week's latest `Accepted` report row, shown beside the POC's Approved hours with the difference FMS minus POC (information only; both cumulative to the week ending, **ASSUMPTION**, Q10). The approved % to pre-fill is a stored `approved_pct` when the task came back (Q9), else by `progress.basis`: Physical = the reported %, Hours = the hours-based %, and the last locked % for a Work Pack with no report row. Completing `UserTask_ApproveCompletion` sends `completionApprovals` (every Work Pack of the week; all or nothing, decision (d)); the task API refuses with 409 "Week ending <d MMM yyyy> must be locked first" when the week before has a period that is not `Locked` (with no earlier period the rule is skipped, **ASSUMPTION**, Q2), then with 400 for approvals that do not cover the week, more than 2 decimals, a value outside 0 to 100 (the column's CHECK; **ASSUMPTION** text, Q8: BPA-61's Blocked rows stay a backstop), a missing remark when the approved % differs from the reported % (from the last locked % when there is no report row), or a remark over 250 characters. The new `ServiceTask_RecordCompletionApproval` (`record-completion-approval`, plan Q7 A) then writes `approved_pct`, `override_remark` (NULL when the approved % is the reported one), `previous_pct` (the last locked %), `approved_by` = `completedBy` and `approved_at`; a row that already holds the same values is left as it is, so a re-run keeps `approved_at` and audits nothing twice. No retraction is stored here (Q3: BPA-61 and BPA-63). After the approval the instance waits at `ServiceTask_PrepareProgressCheck` until BPA-61 builds its worker.

**As built by BPA-61 (E2-11).** After the approval, `ServiceTask_PrepareProgressCheck` (`prepare-progress-check`) builds `progressChecks`, one per row of the week with an `approved_pct`: `newPct`, `previousPct` (the last locked %, 0 when none) and `retractionApproved` (true only for an `Approved` `progress_retraction` of that row whose `approved_pct` equals `newPct`, decision (a)). `Decision_ProgressRule` runs once per Work Pack; the new `ServiceTask_RecordProgressResult` (`record-progress-result`, plan Q3 b) writes `rule_result` (Accepted, Blocked or NeedsRetraction; one `audit_log` row per change; the same result again changes nothing) and sets `validationMessages` (one per Work Pack that is not Accepted, reset on every pass; number format without trailing zeros is an **ASSUMPTION**). Blocked sends the week back to `UserTask_ApproveCompletion`; NeedsRetraction goes to `UserTask_ApproveRetraction` (BPA-63 writes `progress_retraction`; BPA-61 creates none); Accepted goes on to `ServiceTask_CalculateEarnedManhours` (BPA-62). A week with no approved % fails the prepare job (**ASSUMPTION**). ABOVE_100 and BELOW_0 cannot arise through the screen (BPA-60 refuses them), so they are a backstop.

#### 13.3.5 `progress_retraction`
`id`; `workpack_progress_id` uuid NOT NULL FK; `requested_by` text NOT NULL (Camunda identity); `reason` text NOT NULL CHECK (btrim(reason) <> ''); `decision` text NULL CHECK IN (`Approved`, `Declined`); `decision_reason` text NULL (required when Declined **(A)**); `decided_by` text NULL; `decided_at` timestamptz NULL; `task_key` bigint NULL, UNIQUE (`task_key`, `workpack_progress_id`) (V4, BPA-63). SOR: POC database (FRD-21 §21.7 "documented justification and full audit trail").
**As built by BPA-63 (E2-12).** `task_key` is UNIQUE **with `workpack_progress_id`** (migration V4, plan Q1): one `UserTask_ApproveRetraction` decides every Work Pack that waits for a retraction, so the one task key sits on several rows, one per Work Pack, and stays the re-run key of the record step. **The request** is written by `ServiceTask_RecordCompletionApproval` in the transaction of the approval (plan Q3): when a Work Pack's approved % is below its last locked % and no `Approved` retraction of the row is for exactly this %, PPC must send a `retractionReason` (task API, 400 "A retraction reason is required when completion falls below last week (<prev>%)"; at most 250 characters, **ASSUMPTION** text) and an open row is written with `requested_by` = `completedBy`, `reason` and `approved_pct` = the new %, `decision` NULL. At most one open request per Work Pack row: a re-approval updates it, or deletes it when no retraction is needed any more (**ASSUMPTION**). A decided row (Approved or Declined) is never changed, so a re-approval at a different % makes a new request and an old `Approved` one is kept (BPA-61 Q4). **The decision:** `UserTask_ApproveRetraction` (project-manager) takes `retractionDecisions` `[{workpackNumber, retractionDecision, reason}]`, one entry for each open request of the week (400 "Decisions must cover every Work Pack waiting for a retraction", **ASSUMPTION**); a Declined entry needs a reason of at most 250 characters (D8; 400 "Reason is required"); the requester may not decide (409 "You cannot approve a retraction you requested", any decision, checked by the task API and again by the worker). `ServiceTask_RecordRetractionDecision` (`record-retraction-decision`) writes `decision`, `decision_reason` (NULL when Approved), `decided_by` = `completedBy`, `decided_at` and `task_key` on every open row in one transaction, with an `audit_log` row per column, and sets `retractionOutcome` = "Approved" only when every Work Pack is Approved, else "Declined" (the gateway tests it); a decline also clears `validationMessages` (**ASSUMPTION**). All Approved: the progress check runs again and every row passes (`retractionApproved`, BPA-61); any Declined: back to `UserTask_ApproveCompletion`, the Approved rows stay Approved for their exact %. The read model `GET /progress-periods/{weekEnding}/workpacks` gains `retractionReason`, `retractionRequestedBy` (the open request), `retractionDeclinedReason` (the latest decline for the % now approved; gone once PPC changes the % or a new request is open) and `retractionApproved` (an Approved retraction is for the stored %), all derived, none stored. The Project Manager's screen lists the rows that have an open request.

#### 13.3.6 `activity_progress`
| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `activity_ref` | text | NOT NULL | FK → `activity(activity_ref)`; part of UNIQUE (activity_ref, progress_period_id) | P6 via D365 PMS | |
| `progress_period_id` | uuid | NOT NULL | FK | POC database | |
| `actual_pct` | numeric(5,2) | NOT NULL | CHECK (actual_pct BETWEEN 0 AND 100); hours-weighted roll-up (E2-D10 **(A)**) | POC database (real: D365 PMS) | |
| `budgeted_units` | numeric(9,2) | NULL | snapshot of `activity.budgeted_units` used | P6 via D365 PMS | FRD-21 §21.5.2 #22 |
| `earned_manhours` | numeric(11,2) | NULL | = the unrounded activity % / 100 × budgeted_units, rounded half-up to 2 dp **(A)** (BPA-62, plan Q1: not the stored `actual_pct`, which is rounded); NULL when budgeted_units is NULL (A-2299 case) | POC database (real: D365 PMS) | FRD-21 §21.5.2.1 #3 |
Never updated once its period is Locked (FRD-21 §21.9.1 "stored weeks are never overwritten").
**As built by BPA-62 (E2-13).** `ServiceTask_CalculateEarnedManhours` (`calculate-earned-manhours`, re-run key the (activity, week) row and its values) stores one row per activity that has at least one Released, In Progress or Completed Work Pack (Draft excluded), in one transaction, with one `audit_log` row per changed column (D64). A Work Pack's % is this week's `workpack_progress.approved_pct`, else the approved % of the latest Locked week before it, else 0 (BPA-60's last locked %, not `previous_pct`); its weight is the sum of its `workpack_phase.manhours`. `actual_pct` = Σ(% × weight) ÷ Σ weight, half-up to 2 dp; `earned_manhours` is worked out from the unrounded % (one division), so scenario "not started counts at 0%" gives 33.33% and 400.00; NULL without budgeted units; `budgeted_units` is the activity's current value copied onto the row. A week that is Locked fails the job with no retries ("Week ending <d MMM yyyy> is locked", as BPA-60) and nothing is written; an unlocked week is recalculated (BPA-66), a row whose activity has no counted Work Pack any more is deleted (**ASSUMPTION**), and an activity with Σ weight 0 gets 0.00% and, with budgeted units, 0.00 Earned (**ASSUMPTION**). An activity with no counted Work Pack (A-2301) has no row. `GET /api/v1/progress-periods/{weekEnding}/earned-manhours` (ppc-team, cost-controller; 404 "Week not found", **ASSUMPTION** text) shows each row with `lastLockedEarnedManhours` (the activity's row in the latest Locked week before it) and `weekIncrease` = Earned − that value (0 when none; absent without Earned; derived, never stored, **ASSUMPTION**). After the calculation the instance goes on to `ServiceTask_PrepareVarianceCheck` (BPA-64, no worker yet).

### 13.4 New reference copies (domain A, seeded)

#### 13.4.1 `cbs_forecast`
`id`; `cbs_code_ref` text NOT NULL UNIQUE (D365 F&O Cost Control Report); `current_forecast_mh` numeric(11,2) NULL (D365 F&O Cost Control Report, FRD-22 §22.5.3.2); `revised_budget_cost` numeric(15,2) NULL (D365 F&O Cost Control Report, FRD-22 §22.5.4); `currency` text NOT NULL DEFAULT `'SAR'` **(A)**.

#### 13.4.2 `cbs_actual_cost`
`id`; `cbs_code_ref` text NOT NULL (D365 F&O Cost Control Report); `period_month` date NOT NULL (first day of month); `actual_cost` numeric(15,2) NOT NULL (**new label `D365 F&O Finance`**, FRD-22 §22.5.3.1: project posted transactions); UNIQUE (cbs_code_ref, period_month). Cumulative actual cost = sum of months up to the period **(A)**.

**Actual man-hours by CBS are not a reference copy**: they are the sum of approved line hours whose time sheet carries that `cbs_code_ref` (POC database). A line whose time sheet has no CBS (D40) is counted under "No CBS" and never alerts **(A)**.

#### 13.4.3 `cbs_block` (in V2 now: read by BPA-69, Sprint 4; F6, BPA-48 comment 10508)
`id`; `cbs_code_ref` text NOT NULL (D365 F&O Cost Control Report); `block_type` text NOT NULL CHECK IN (`DigitalTimesheet`, `FmsTimesheet`, `Procurement`, `Reimbursement`, `AssetUtilization`) (FRD-22 §22.3.1 list); `is_closed` boolean NOT NULL DEFAULT false (D365 F&O Cost Control Report); UNIQUE (cbs_code_ref, block_type). For the POC this is POC master data (Khitaba, 10 Nov 2026), real SOR D365 F&O Cost Control Report. No row in cbs_block = open **(A)**.
`cbs_reopen_request` is **not** in V2: it belongs to E2-20 / BPA-70, which stays parked (F7). The `pcon-manager` persona is not added either.

**As built by BPA-69 (E2-21).** `cbs_block` is read, only, by `CbsBlockRepository.closedForProductiveHours(cbsCodeRef)`: true when the time sheet carries a CBS (`digital_timesheet.cbs_code_ref`, BPA-15) and a row with block type `FmsTimesheet` has `is_closed = true`; no CBS (D40) or no row is false (no row means open, **ASSUMPTION**); the other block types are not read. That one call feeds `cbsClosed` of `Decision_HoursWithinBudget` (rule 1, before leave, daily limit and phase budget) in `HourLineService.checkBudget` (add, upload row, change and the Timekeeper's amend; the last two **ASSUMPTION**) and in `PrepareHoursSubmissionWorker` at send; the text is `HourLineChecks.cbsClosedMessage` "CBS <code> is closed for productive hours" (**ASSUMPTION**, Jira): 400 at save, the row outcome of an upload, and `validationMessages` at send (the send step's `outputElement` maps CBS_CLOSED to `lineCheck.cbsClosedMessage`). A CBS closed after a line was saved blocks that line at send; as with any Blocked line (BPA-51) the send then stops as a whole and returns the instance to Book hours, the other Workers' valid lines waiting, until the line is deleted (a re-opened CBS is BPA-70, parked; **ASSUMPTION**, Ahsan 23 Nov 2026, QA review). Nothing in the POC opens or closes a CBS (BPA-70 is parked). Nothing here changes the schema.

### 13.5 New: `variance_alert` (domain E)
`id`; `progress_period_id` uuid NULL FK (NOT NULL until V6; null only for a daily close `Cost` alert, BPA-65); `cbs_code_ref` text NOT NULL (D365 F&O Cost Control Report); `alert_type` text NOT NULL CHECK IN (`Manhour`, `Cost`); `actual_value` numeric(15,2) NOT NULL; `baseline_value` numeric(15,2) NOT NULL; `variance_pct` numeric(7,2) NOT NULL; `recipient_username` text NOT NULL FK → `app_user(username)` (Camunda identity); `channel` text NOT NULL CHECK IN (`Email`, `InSystem`); `sent_at` timestamptz NOT NULL; UNIQUE (progress_period_id, cbs_code_ref, alert_type, recipient_username, channel) — idempotency key for `send-variance-alerts`. Not reusing `notification`: its `drawing_ref` and `revision` are NOT NULL (BPA-16). **V5 and V6 change the recipient columns and the key (the UNIQUE above is replaced by partial unique indexes), and V6 adds `alert_date` date NOT NULL: see the as-built notes of BPA-64 and BPA-65 below.**

#### 13.5.1 New: `cbs_review` (domain H)
`id`; `progress_period_id` uuid NOT NULL FK; `cbs_code_ref` text NOT NULL (D365 F&O Cost Control Report); `remark` text NULL CHECK (char_length(remark) <= 500) **(A)**; `reviewed_by` text NOT NULL (Camunda identity); `reviewed_at` timestamptz NOT NULL; UNIQUE (progress_period_id, cbs_code_ref). SOR: POC database (Cost Controller review of the week, FRD-22 §22.4, §22.5.6.5 "Remarks"). Added for E2-14.
**As built by BPA-64 (E2-14).** `ServiceTask_PrepareVarianceCheck` (`prepare-variance-check`) builds `varianceChecks`, one per CBS that has Approved line hours up to the week ending or a `cbs_forecast` row (plan Q3): `cbsCodeRef`, `actualManhours` (cumulative Approved hours with `work_date` on or before the week ending whose time sheet carries the CBS), `currentForecastManhours`, and for BPA-65 `revisedBudgetCost` and `actualCost` (the sum of `cbs_actual_cost` up to the week ending's month); a figure that does not exist is null. Lines whose time sheet has no CBS (D40) are the "No CBS" total and never a check. Nothing is stored there. The two rule tasks now map their inputs from `varianceCheck` and each result keeps its `cbsCodeRef` and figures (without the mapping every CBS came out `NO_FORECAST` and the send step could not tell which CBS alerted). `ServiceTask_SendVarianceAlerts` (`send-variance-alerts`) sends the man-hour alert for each `OVER_15_PCT` result (the cost alert is BPA-65's): every member of the group `cost-controller` gets one `InSystem` and one `Email` row, and the PCON Manager's address (`bpa.alerts.pcon-manager-email`, D3) gets one `Email` row; a row exists once per (period, CBS, type, recipient, channel), so a retry sends nothing new and a new week alerts again. The text is "Man-hours on <CBS> are <pct>% over the Current Forecast (<actual> of <forecast> MH), week ending <d MMM yyyy>", the percentage and both figures with 2 decimals half-up; the email subject "Man-hour alert: <CBS>, week ending <d MMM yyyy>" is an **ASSUMPTION**. The in-system row is written first, the email is sent when its row is not there and recorded after (at-least-once, as BPA-16); a mail failure ends in Camunda's tries and an incident. **Migration V5:** `variance_alert.recipient_username` is nullable, a new `recipient_email` holds the PCON Manager's address, exactly one of the two is set (CHECK), and the unique key is the index `variance_alert_once` over (period, CBS, type, `coalesce(recipient_username, recipient_email)`, channel). The service user `bpa-service` has GROUP READ on `cost-controller` (persona sync, **ASSUMPTION**, as BPA-16's two groups). `UserTask_ReviewActualManhours` (cost-controller) takes `cbsReviews` `[{cbsCodeRef, remark}]`: the task API refuses with 400 "Reviews are required", "Remark can be at most 500 characters", "CBS is not part of this review" (**ASSUMPTION** texts) and "A remark is required for <CBS> (alert raised)" (the story's) for every CBS with a Manhour alert in the period. The new `ServiceTask_RecordCbsReview` (`record-cbs-review`, plan Q9) then writes one `cbs_review` row per CBS (remark NULL when blank, `reviewed_by` = `completedBy`, `reviewed_at`; updated in place when the week comes back from the Project Manager; one `audit_log` row per changed column) and the week goes on to `UserTask_ApproveWeeklyProgress` (BPA-66). `GET /api/v1/progress-periods/{weekEnding}/cbs-actuals` (cost-controller, project-manager; 404 "Week not found", **ASSUMPTION** text) shows each CBS with the actual (worked out when called), the forecast, the ETC (forecast minus actual, negative when over), the variance %, the result (the decision's three rules copied in Java, **ASSUMPTION**), whether a Manhour alert exists for the period and the remark, plus `noCbsManhours`; `GET /api/v1/me/variance-alerts` (the same two groups) lists the session user's in-system alerts, newest first. **Month lock and snapshot (D5, plan Q1 A):** `MonthLockJob` runs at 00:10 Asia/Riyadh (**ASSUMPTION**) and calls `MonthLockService.lockDueMonth(businessDate)`: on or after `hours.monthLockDay` (1 or 16) the previous month locks (only that month; a longer gap is not caught up, **ASSUMPTION**): one `hours_month_lock` row (month UNIQUE, so once) and one `cbs_manhour_snapshot` row per CBS and activity with the Approved hours dated in that month, in one transaction; a snapshot is never updated, so hours approved later for a closed month change none, and lines with no CBS have no row. Refusing hours dated in a locked month is BPA-67.

**As built by BPA-65 (E2-15).** `ServiceTask_SendVarianceAlerts` (`send-variance-alerts`) also sends the **cost alert** from `costCheckResults`: for each `OVER_10_PCT` result every member of the group `project-manager` gets one `InSystem` and one `Email` row (the address is `app_user.email`), and the PCON Manager's address (`bpa.alerts.pcon-manager-email`) gets one `Email` row; the Cost Controller gets none. The text is "Cost on <CBS> is <pct>% over the Revised Budget (<actual> of <budget> SAR), <d MMM yyyy>", the percentage half-up to 2 decimals on the unrounded variance (275000.01 is 10.000004%, alerts, shown 10.00) and both amounts with 2 decimals; the date is the **date of the check** (Asia/Riyadh), not the week ending; the email subject "Cost alert: <CBS>, <d MMM yyyy>" is an **ASSUMPTION**. **Migration V6:** `progress_period_id` is nullable, with a CHECK that only a `Cost` alert may have none (a Manhour alert always belongs to its week); `alert_date` date NOT NULL (the business date the alert is for; existing rows backfilled from `sent_at` in Asia/Riyadh); the once-only key is now two partial unique indexes: `variance_alert_manhour_once` on (period, CBS, type, `coalesce(recipient_username, recipient_email)`, channel) for `Manhour` (BPA-64's guard, unchanged: once per **period**) and `variance_alert_cost_once` on (CBS, `coalesce(recipient)`, channel, `alert_date`) for `Cost` (once per CBS, recipient, channel and **day**, whichever check sends it). **Daily close check:** `DailyCloseCostCheckJob` (`@Scheduled`, 06:00 Asia/Riyadh, no BPMN process, plan Q1 A) calls `DailyCloseCostCheckService.runFor(today)`: inside the close window (**ASSUMPTION** of the story: from 3 days before `hours.monthLockDay`, the setting `MonthLockJob` also reads, up to and including it; lock day 1 gives 28 Nov to 1 Dec) it checks every CBS with the deployed `Decision_CostVariance` (evaluated through `CamundaDecisionClient`) and sends through the same sender with no period; outside the window it does nothing. The job has no Camunda retries (**ASSUMPTION**): a failure is logged and the next day or the weekly check alerts again. A daily alert has no week; when the weekly check of the same day finds it, it links the rows to its week (`progress_period_id` set, audited), so the review shows the alert and needs a remark; otherwise the alert shows in "My alerts" with its date only. **Check sets:** the weekly cost sums `cbs_actual_cost` up to the week ending's month (as BPA-64), the daily one up to the month of the date; a CBS with only `cbs_actual_cost` rows (no hours, no forecast) is a check too (**ASSUMPTION**), with `NO_FORECAST` and `NO_BUDGET`. `CbsActualRow` gains `actualCost`, `revisedBudgetCost`, `costVariancePct`, `costResult` (the decision's three rules copied in Java, **ASSUMPTION**) and `costAlert`; the remark rule of the review covers a Cost alert linked to the period; `VarianceAlert` has `alertDate` (required) and `weekEnding` (optional); `GET /api/v1/me/variance-alerts` is open to every logged-in persona and lists only the session user's own alerts (a project-manager sees cost alerts only, a supervisor an empty list). `bpa-service` has GROUP READ on `project-manager` and `CREATE_DECISION_INSTANCE` on `Decision_CostVariance` (persona sync, **ASSUMPTION**).

### 13.6 Seed additions (named rows)
- `cbs_forecast`: CBS-139-PIP-01 (current_forecast_mh 1000.00, revised_budget_cost 250000.00) — values synthetic.
- `cbs_actual_cost`: CBS-139-PIP-01, 2026-11-01, 180000.00 — synthetic.
- One CBS with no forecast row, to prove "no forecast, no alert".
- `cbs_block`: CBS-139-PIP-01 FmsTimesheet open; CBS-139-PIP-99 FmsTimesheet closed (for BPA-69).
- `worker`: the six HR fields on every seeded worker, synthetic (e.g. `employee_id` `EMP-<badge>`; one worker per `employee_category`; `aramco_id` NULL on at least one).
- `user_project`: each project-scoped test user assigned to one of the two seeded projects, and one user assigned to both, so BPA-77 to BPA-79 have an in-scope and an out-of-scope case **(A)**.
- `worker_leave`: one seeded worker on approved leave for a named date range in the demo month, for BPA-75's "on leave" scenario **(A)**.
- Personas: `timekeeper` E9008, `production-supervisor` E9009, `cost-controller` E9010, `project-manager` E9011 (synthetic, L8).

### 13.7 Addenda to the delta

#### Addendum 10 Nov 2026 (BPA-60 review)
- `workpack_progress.override_remark` text NULL, ≤ 250 characters; required by the API when approved_pct <> reported_pct. SOR: POC database. FRD-21 §21.7, §21.9.1.
- `progress_retraction.approved_pct` numeric(5,2) NOT NULL: the % the retraction was requested and approved for; an approval applies only when the newly approved % equals it (BPA-61 review). SOR: POC database.
- Seed (§8): activity `A-2301` (P6 via D365 PMS) with budgeted units 1200 and no Work Packs, for the end-to-end demo (BPA-68), so its Earned man-hours are not mixed with seeded Work Packs on A-2201 (BPA-62 roll-up).

#### Addendum 2 (S4, S5; 10 Nov 2026)
- `fms_hours_export`: add `period_month` date NOT NULL (first day of the month); unique key becomes (`progress_period_id`, `period_month`) (S5). Add `fms_rejected_at` timestamptz NULL and `fms_rejected_reason` text NULL (S4; CHECK both null or both set). SOR: POC database.
- No new column for S2/S3: Employment Type comes from `worker.agency_flag` (myPeople), CBS Cost Centre from `workpack.department_ref` (D365 F&O).
- BPA-148 (16 Dec 2026, Ahsan): four more file columns, no new table or column: Workpack number (`workpack.workpack_number`), Estimated Hrs (`hour_journal_line.estimated_hours`), Booked Hrs and Approved Hrs (sums of `digital_timesheet_line.hours` per Worker and Work Pack up to the week ending, without Rejected and Approved only). ASSUMPTION: no STAR document names them.

#### Addendum 3 (FRD options, 10 Nov 2026)
- (PARKED with BPA-71, D2: not in V2) `hours_approval` (E2-22): `id`; `hours_submission_id` uuid NOT NULL FK (was written `timesheet_submission_id`; the table is `hours_submission`, §2.1); `stage` text NOT NULL CHECK (LineManager, HrManager); `decision` text NOT NULL CHECK (Approved, Returned, Rejected); `reason` text NULL (required for Returned/Rejected); `decided_by`, `decided_at`; audit columns. UNIQUE (submission, stage, round). SOR: POC database.
- (PARKED, D2) `hours_submission.approval_route` text NOT NULL DEFAULT 'Production' CHECK (Production, HR) (route fixed at send).
- `digital_timesheet_line.reported_completion_pct` numeric(5,2) NULL CHECK 0-100 (C-E2-10, information only).
- `completion_report_row.source` text NOT NULL CHECK (FMS, PMS) (C-E2-3). **Relaxed by V3 (BPA-59):** `source` is NULL-able and set only for FMS or PMS; `source_raw` text NULL holds the cell as written.
- `hours_month_lock` (S5): `id` uuid PK; `month` date NOT NULL UNIQUE (first day); `locked_at` timestamptz NOT NULL; `lock_day` smallint NOT NULL CHECK (lock_day IN (1, 16)); audit columns. SOR: POC database. (Rev. 2: `id` PK added and `month` made UNIQUE, to follow the `id uuid` convention of every other table.)
- Settings (application.yaml): progress.basis, progress.source, hours.monthLockDay, alerts.pconManagerEmail (hours.approvalRoute dropped, D2).

#### Addendum 4 (DoR decision D5, 10 Nov 2026)
- `cbs_manhour_snapshot`: `id`; `month` date NOT NULL (first day); `cbs_code_ref` text NOT NULL (SOR D365 F&O CCR); `activity_ref` text NOT NULL (SOR P6 via D365 PMS); `approved_manhours` numeric(10,2) NOT NULL; `frozen_at` timestamptz NOT NULL; audit columns. UNIQUE (month, cbs_code_ref, activity_ref). Written once at the month lock; never updated (FRD-22 §22.8.1). SOR of the row: POC database.

#### Addendum 5 (11 Nov 2026: access scope and leave; BPA-48 item 11)
Business need decided in Jira (BPA-76 to BPA-79 bring back project scope; BPA-75 blocks hours for a Worker on approved leave). Column design approved by Ahsan on 11 Nov 2026; Q-DM23 and Q-DM24 decided (§13.Q).

#### `user_project` (domain: Access scope)
| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `username` | text | NOT NULL | FK → `app_user(username)` **(A, Q-DM24)**; part of UNIQUE (username, project_ref) | Camunda identity | BPA-76 |
| `project_ref` | text | NOT NULL | FK → `project_job_code(project_ref)` (V1 has no `project` table; `project_job_code.project_ref` is the UNIQUE project key) | D365 F&O Project Management | BPA-76 to BPA-79 |
SOR reason: POC database **(A)**: no STAR system of record holds which portal user may see which project. Rows written by the PPC Team (BPA-76) and seeded (§8). Audit columns record who assigned and when. Note: this brings back the project-scope idea that `user_role_scope` held before BPA-44 removed it (ADR 0005); the new table holds project only, not department or role.

**As built by BPA-76.** The PPC Team is now the second writer of `user_project` (the S22 persona sync stays the first, and only while a user has no row, ADR 0005). `UserProjectRepository.assign` inserts a row (`ON CONFLICT (username, project_ref) DO NOTHING`, so a duplicate writes nothing) and `unassign` deletes it; each writes **one `audit_log` row per business column** (`username`, `project_ref`; `old_value` null on an assignment, `new_value` null on an unassignment; `username` of the audit row is the ppc-team session user, D64). The API is `GET /api/v1/users` (every `app_user`, by username in byte order, with its groups read from Camunda: `bpa-service` holds GROUP READ on all eleven groups), `GET /api/v1/projects` (the `project_job_code` projects), `GET` and `POST /api/v1/users/{username}/projects` and `DELETE /api/v1/users/{username}/projects/{projectRef}`, all ppc-team only. Texts: 400 "Project PRJ-999 does not exist" and 400 "PRJ-139 is already assigned to project-engineer" are Jira's; 404 "User not found" and 404 "PRJ-140 is not assigned to project-engineer" are **ASSUMPTION**. A user may have several projects (decision 11 Nov 2026). Removing a user's last project is allowed: the next application start seeds the projects `personas.yaml` lists for that user again, if it lists any (ADR 0005; `project-engineer` has none); the screen says so. **Nothing reads these rows to limit what a user sees yet** (BPA-77 to BPA-79).

#### `worker_leave` (domain: A, reference copy)
| Column | Type | Null | Constraint | SOR | Source |
|---|---|---|---|---|---|
| `id` | uuid | NOT NULL | PK | — | |
| `worker_id` | uuid | NOT NULL | FK → `worker(id)` | myPeople | BPA-75 |
| `leave_from` | date | NOT NULL | | myPeople | BPA-75 |
| `leave_to` | date | NOT NULL | CHECK (leave_to >= leave_from); inclusive | myPeople | BPA-75 |
SOR: myPeople **(A)**, read-only seeded copy with synthetic values. Only **approved** leave is stored, so there is no status column **(A, Q-DM23)**. A Worker is "on leave" on a date when a row has `leave_from <= work_date <= leave_to` (**worker-checked** by `Decision_HoursWithinBudget`, rule "on leave blocks", BPA-75). Overlapping rows for one Worker are allowed and harmless.

**As built by BPA-75 (E2-22).** `worker_leave` is read, only, by `WorkerLeaveRepository.onLeave(workerId, workDate)`: true when a row of the Worker has `leave_from <= work_date <= leave_to` (both ends inclusive; overlapping rows are harmless). No table change. That one call feeds `workerOnLeave` of `Decision_HoursWithinBudget` (rule 2, after a closed CBS, before the daily limit and the phase budget) in `HourLineService.checkBudget` (add, upload row, change and the Timekeeper's amend; the last two **ASSUMPTION**) and in `PrepareHoursSubmissionWorker` at send. Any approved leave on a date blocks the whole day (decision 12 Nov 2026: half-day leave is out of scope). The text is `HourLineChecks.workerOnLeaveMessage` "Worker <badge> is on leave on <d MMM yyyy>" (Jira; the date is the work date): 400 at save, the row outcome of an upload (the other valid rows are saved), and `validationMessages` at send (the send step's `outputElement` maps WORKER_ON_LEAVE to `lineCheck.workerOnLeaveMessage`). Jira's SOR Notes name `(employee_ref, leave_date, status)`; the table as built here has no status because only approved leave is stored (Q-DM23), so "leave not yet approved" is a Worker with no row.

### 13.Q Questions decided

| # | Item | Decision |
| --- | --- | --- |
| Q-DM16 | DB CHECK `hours >= 0` vs entry `> 0` | **Decided** as proposed (keeps BPA-13 fixtures valid); Khitaba for the PO, 11 Nov 2026 |
| Q-DM17 | Roll-up Work Pack % → activity % | **Decided**: hours-weighted (E2-D10); Khitaba for the PO, 11 Nov 2026 |
| Q-DM18 | Earned MH rounding | **Decided**: half-up, 2 dp; Khitaba for the PO, 11 Nov 2026 |
| Q-DM19 | Week with no approved hours | **Decided**: file with headers only; Khitaba for the PO, 11 Nov 2026 |
| Q-DM20 | Several completion reports per period | **Decided**: latest accepted wins; Khitaba for the PO, 11 Nov 2026 |
| Q-DM21 | V2 vs V1 regeneration | **Decided**: V1 frozen, V2 (Ahsan, 11 Nov 2026) |
| Q-DM22 | `worker.employee_id` unique? | **Decided**: UNIQUE (Ahsan, 11 Nov 2026) |
| Q-DM23 | `worker_leave` scope | **Decided**: only approved leave is stored; no status column (Ahsan, 11 Nov 2026) |
| Q-DM24 | `user_project.username` reference | **Decided**: FK → `app_user(username)` (Ahsan, 11 Nov 2026) |
| Q-DM25 | One line per Worker, date and phase: plain UNIQUE (delta rev. 2) or ignore Rejected lines (epic spec A5) | **Applied in V2 (BPA-48, 13 Nov 2026): ignore Rejected lines** (partial unique index). Departs from the DDL approved on 11 Nov; Ahsan, Khitaba and Faraz to confirm in the BPA-48 PR |
| Q-DM26 | How `user_project` is seeded | **Applied (BPA-48, ASSUMPTION): the S22 persona sync** writes it from a `projects:` list per persona in `personas.yaml`: timekeeper PRJ-139, production-supervisor PRJ-139, cost-controller PRJ-140, project-manager PRJ-139 and PRJ-140 |

### 13.8 Dashboard sources (v0.8, delivered as V10; BPA-138 plan sections 3.2 and 4, BPA-139)

Three seeded copies the dashboard reads need. All ASSUMPTIONS (decided by Ahsan, 2 Dec 2026). `id uuid` and the four audit columns as every table (§1.2).

| Table | Column | Type | Null | Constraint | SOR | Note |
|---|---|---|---|---|---|---|
| `project_info` | `project_ref` | text | NOT NULL | UNIQUE; FK `project_job_code(project_ref)` | D365 F&O Project Management | one row per project |
| | `name` | text | NOT NULL | | D365 F&O Project Management | |
| | `stage` | text | NOT NULL | none (stored text) | D365 F&O Project Management | "In Progress", "Planned", ... as the source sends it |
| | `health` | text | NOT NULL | none (stored text) | D365 F&O Project Management | **never computed by the POC** |
| `activity_plan_week` | `activity_ref` | text | NOT NULL | FK `activity(activity_ref)`; UNIQUE with `week_ending` | P6 via D365 PMS | |
| | `week_ending` | date | NOT NULL | a Thursday | P6 via D365 PMS | |
| | `planned_hours` | numeric(9,2) | NOT NULL | CHECK >= 0 | P6 via D365 PMS | hours planned **in** the week, not cumulative; the dashboard sums them up to the end of its range; **no spread is derived from the baseline dates** |
| `yard` | `work_location` | text | NOT NULL | UNIQUE | myPeople (ASSUMPTION; FMS is the other candidate) | matches `worker.work_location` |
| | `supervisor_employee_ref` | text | NOT NULL | | myPeople (ASSUMPTION) | |
| | `supervisor_name` | text | NOT NULL | | myPeople (ASSUMPTION) | the time sheet's Yard Supervisor is the supervisor of its Worker's yard |

**Demo seed (profiles `local` and `showcase` only).** `db/demo/R__seed_reference_data_demo_dashboard.sql`: 22 Work Packs for PRJ-139 and 10 for PRJ-140 in all four statuses (WP-900001 to WP-900032; fake Camunda keys from 9e12, so no process), the 12 seeded Workers assigned across the Assigned ones, about 330 time sheet lines over work dates 26 Oct to 19 Nov 2026 in every status with submission and decision history, progress periods 29 Oct, 5 Nov and 12 Nov Locked and 19 Nov open with `activity_progress` computed by the EarnedManhoursService formula, CBS forecasts and costs (no man-hour snapshot and no `hours_month_lock` row: the nightly month lock job writes both), more `worker_leave`, two more agency Workers, a third project PRJ-142 ("Planned", no Work Pack) and the rows of the three tables above. Idempotent (`ON CONFLICT DO NOTHING` or `WHERE NOT EXISTS`); `created_by` is `seed-demo`.

---

## 14. Chat (v0.9, delivered as V11; BPA-147 checkpoint 1)

### 14.1 Why the POC database (S17)

No STAR system (D365 F&O, SAP, FMS, myPeople) holds chat between portal users, and the POC is the only place its users meet. So the three tables are **POC workflow data, discarded at the end of the POC**. The user is the Camunda identity (`app_user.username`, written by the S22 persona sync alone); the Work Pack is the POC's own table. `id uuid` and the four audit columns as every table (§1.2); every foreign key is ON DELETE NO ACTION.

**Keys (QA review of BPA-147, 4 Dec 2026).** Two tables have no `id uuid`, like `app_user` (D63): `chat_read_marker` is keyed by `(thread_id, username)` and `bell_state` by `username` (one row per user), so a surrogate id would carry nothing. Their `audit_log` rows therefore use a generated `record_id` (bell) and the thread id (read marker). **Known limit (POC):** `chat_message.seq` is assigned at insert, not at commit, so two messages sent at the same moment can commit in the opposite order; a viewer that read the later one first would not fetch the earlier one until it reloads the thread. Not handled in the POC.

### 14.2 Tables

| Table | Column | Type | Null | Constraint | SOR | Note |
|---|---|---|---|---|---|---|
| `chat_thread` | `kind` | text | NOT NULL | CHECK in (`WorkPack`, `Direct`) | POC database | a thread is created by its first message |
| | `workpack_id` | uuid | NULL | FK `workpack(id)`; UNIQUE where kind = WorkPack | POC database | WorkPack threads only: one thread per Work Pack |
| | `user_a`, `user_b` | text | NULL | FK `app_user(username)`; `user_a < user_b` in byte order; UNIQUE pair where kind = Direct | Camunda identity | Direct threads only: so A to B and B to A are one thread |
| | | | | CHECK `chat_thread_shape` | | a WorkPack thread has the Work Pack and no users; a Direct thread has two users and no Work Pack |
| `chat_message` | `seq` | bigint | NOT NULL | GENERATED ALWAYS AS IDENTITY; UNIQUE | POC database | one global order; the id of an event on the live stream (checkpoint 2) |
| | `thread_id` | uuid | NOT NULL | FK `chat_thread(id)`; index (`thread_id`, `seq`) | POC database | |
| | `sender_username` | text | NOT NULL | FK `app_user(username)` | Camunda identity | |
| | `body` | text | NOT NULL | CHECK `chat_message_body`: 1 to 2000 characters, at least one non-blank character, no control character except tab, line feed and carriage return | POC database | **plain text, stored and shown verbatim, never as HTML** (ASSUMPTION) |
| | `client_ref` | uuid | NULL | UNIQUE (`sender_username`, `client_ref`) where not null | POC database | the sender's own id: an idempotent send (S7) |
| | `sent_at` | timestamptz | NOT NULL | | POC database | from the injected `Clock` (S9) |
| `chat_read_marker` | `thread_id`, `username` | uuid, text | NOT NULL | PRIMARY KEY (both); FK `chat_thread(id)`, `app_user(username)` | POC database, Camunda identity | |
| | `last_read_seq` | bigint | NOT NULL | CHECK >= 0 | POC database | the user has read the thread up to this `seq`; it only ever grows and is clamped to the thread's last `seq` |

### 14.3 Audit (D64)

One `audit_log` row per business column of a new message (`thread_id`, `sender_username`, `client_ref` when given, `sent_at`), by the sender. **The body is not copied into the audit log** (ASSUMPTION, plan question Q6): the table itself is the record.

### 14.4 Rules the service enforces (ASSUMPTIONS)

- **Access:** a Work Pack thread follows `ProjectScope` (BPA-77): a user with no `user_project` row for the Work Pack's project gets 403 "Project PRJ-142 is not assigned to you". A direct thread is only ever the caller's thread with the named peer; **every authenticated user may be messaged** (default, Khitaba to confirm: plan Q1). A user whose only group is `leadership` is refused by `LeadershipScopeFilter` (ADR 0005) on every chat path, so the `leadership` persona is **left out of the people list and cannot be messaged** (checkpoint 5: a direct message to it, or a read of its direct thread, is 404 "User not found"; ASSUMPTION: its username is its group, 09 S22; plan Q3).
- **Unread:** a user's unread count in a thread is the number of messages by others with `seq` above their marker (no marker is 0). The "first bell use" baseline of the plan arrives with checkpoint 2.
- **Rate limit:** 30 messages a minute per user (an in-memory sliding window over the injected clock): the 31st is 429 "Too many messages; wait a moment".

### 14.5 Bell state (checkpoint 2, delivered as V12)

| Table | Column | Type | Null | Constraint | SOR | Note |
|---|---|---|---|---|---|---|
| `bell_state` | `username` | text | NOT NULL | PRIMARY KEY; FK `app_user(username)` | Camunda identity | one row per user, made by the first bell use |
| | `baseline_at` | timestamptz | NOT NULL | | POC database | the first bell use: a message sent before it, or a task created before it, is not new |
| | `tasks_seen_at` | timestamptz | NOT NULL | | POC database | new tasks are the open tasks of the user's groups created **strictly after** this; opening My tasks or "Mark all as read" moves it to now |

POC database for the same reason as the chat tables (§14.1): no STAR system holds what a portal user has seen on the bell. Audit: one `audit_log` row per business column when the row is made and when "tasks seen" moves. **What the bell counts (ASSUMPTIONS of the plan):** new tasks (open tasks of any of the user's groups, of the elements the portal serves, read from Camunda with one search per group) plus unread chat messages (by others, above the read markers, sent strictly after `baseline_at`); the drawing-revised notices are not on the bell (decision of the Build Lead, 4 Dec 2026). **Live stream:** nothing is stored; the open streams are held in memory (one backend instance), see `api/openapi.yaml` `GET /api/v1/me/stream`.
