# Review instructions: STAR BPA POC

Used by the `qa-reviewer` subagent before a PR is opened, and by any reviewer after. Findings never
approve or block a PR on their own; Ahsan approves and merges.

Inputs for every review: the diff against `main`, the Jira item (read with the Atlassian MCP), the
item's plan (`intent/<EPIC-KEY>-<kebab>/plans/BPA-<n>.md`), the epic's `spec.md`, CLAUDE.md,
docs/02 (DoR and DoD) and docs/04 (conventions).

## Passes
Run three passes and tag each finding with its pass and a severity.

**Bugs**
- Logic errors, broken edge cases, regressions, wrong error handling.
- Every boundary value and unhappy path in the Gherkin scenarios behaves as stated.
- Workers idempotent on their business key; retries and BPMN errors as the ADRs say.
- Dates and times: business dates in the configured business zone, timestamps in UTC, no `now()` in
  FEEL or DMN.

**Security and data**
- No secrets, tokens or passwords committed; `.env` values only as placeholders.
- No real personal data. Test and seed people are obviously synthetic (e.g. "Worker E1001").
- No client names, no names of people from source documents, no signed-document IDs or file names;
  codename "STAR" only; sources cited by source-register key.
- Backend enforces authorisation (group and scope, 403); the UI only hides.
- Injection risks, unsafe file handling, missing input validation.

**Compliance**
- The diff does what the Jira acceptance criteria say, and nothing outside the item.
- The diff matches the plan: every file in "Files that change" is touched or explained; every changed
  file appears in the plan or the plan was updated in the same commit.
- One test per Gherkin scenario, named `BPA<n>_<camelCaseScenarioTitle>`; each was shown failing first.
- Names follow docs/04 (process, element, decision IDs; tables; `_ref` columns; API paths; JSON fields).
- Every field touched has exactly one SOR, matching docs/03 and the data model.
- BPMN and DMN in the repo are the ones deployed; DMN tables complete (inputs, outputs, hit policy).
- No business rule invented: anything not in a source is marked ASSUMPTION and commented in Jira.
- Plan header complete (docs/04); human-gap log filled in; `Status: Closed` set in the final commit
  before merge (while under review the plan stays `Approved`).
- ADRs or docs updated when the change alters a decision, convention or CLAUDE.md rule.

## Severity
- **Important**: wrong behaviour, security or data-rule breach, missing or failing scenario test,
  diff departs from the plan or the acceptance criteria, invented business rule. Must be fixed or
  explicitly accepted by the reviewer in the PR.
- **Nit**: naming, wording, formatting, small clarity improvements. Cap at 5 per review; list the
  rest as a count.

## Skip
- Generated files (`intent/README.md`, OpenAPI-generated sources, build output).
- Anything CI already enforces (bpmnlint, Redocly lint, formatter) unless CI is not yet running.
- Style preferences not written in docs/04.

## Output format
```
Review: BPA-<n> at <sha>
Important (<count>)
- [Bugs|Security|Compliance] <file>:<line or element> <finding> -> <suggested fix>
Nits (<count>)
- ...
Plan check: <files in plan but not in diff> / <files in diff but not in plan>
Scenarios: <n> in Jira, <n> tests found, missing: <list>
```

When a review flags the same mistake a second time, propose a CLAUDE.md change in the PR
(playbook, Stage 5).

## Review log
Newest last. One entry per review; the full report goes in the PR description.

### BPA-41 at 36aed9e, 29 Oct 2026 (qa-reviewer)
- Code: no Important findings. `test-require-plan.sh` 26 passed, 0 failed when the reviewer ran it.
- Important (2, both on the plan; neither is a BLOCKER, none touched the code):
  - REVIEW.md was listed in the plan but absent from the diff: fixed by this entry; the rewritten plan is committed with it.
  - Plan header: placeholder summary (the Jira item is being created), `Story last updated` is a date not a Jira timestamp, no approval record, `Status: Closed` set before review ended. Accepted as set by the Product Owner's instruction; to be completed once the Jira item exists. `epic BPA-17` form corrected.
- Nits (5), not fixed in this commit:
  - the Windows block also fires on any path containing a backslash, so a POSIX filename with a literal backslash is rewritten;
  - `/d/...` paths with different case and UNC paths are not matched case-insensitively (fails open, as before);
  - the no-`cygpath` fallback is untested;
  - `test-require-plan.sh` is mode 100644, `require-plan.sh` is 100755;
  - "Problem" and "Task as given" are sections outside the docs/04 list.
- Not verified by the reviewer: `test-hooks.sh` (120 passed per the plan), the compose stack, and the claim that the Windows cases failed before the fix (test and fix landed in one commit).

### BPA-42 at f044b8d, 29 Oct 2026 (qa-reviewer)
- Code: 0 BLOCKER, 1 Important, 4 Nits. V1 matches the data model; the seed is within L8 and section 11; the diff stays inside the plan.
- Important (fixed): `notification.revision` (D365 F&O Document Control) had no column comment although `notification` is on the section 7.2 list; added to V1
  and the plan. The 31/31 and 19-table counts could not detect it; a per-column script now checks the rule (141 columns, no differences).
- Nits (4), none changed the work except the plan:
  - `cutting_sheet` and `material_reservation` use `INSERT ... WHERE NOT EXISTS` only, not `UPDATE` then `INSERT` as plan Q4 said (no non-key column to update): plan updated; editing a seeded value adds a row.
  - `drawing_revision` has 8 rows against "about 10": left, all required cases covered.
  - Plan header "Story last updated" carried a comment note: timestamp only now.
  - data-model.md says "approved" while Usama's Jira confirmation is open: set on Ahsan's instruction, recorded in the plan's Human-gap log.
- Not verified by the reviewer: Jira (no sign-in in the session). Flyway itself was run by the author; the reviewer applied both files with psql to a separate throwaway database and got the same counts.


### BPA-43 at a8bb6f2, 30 Oct 2026 (qa-reviewer, review 1 of 2: Part A)
- Code: 0 BLOCKER, 2 Important, 10 Nits. Reviewer reran `./mvnw -B verify` in `eclipse-temurin:21-jdk`: 8 tests, 0 failures, BUILD SUCCESS. Part B not started and not reviewed.
- Important (2):
  - `docker-compose.yml` bpa-app connects to Camunda as the admin (demo/demo), not `bpa-service` (S25, ADR 0005), and the env vars override `application.yml`
    for good: recorded as a temporary deviation in the plan; the compose comment now says Part B deletes both lines.
  - Part A gate requires CI green; `backend.yml` had not run (it triggers on PRs only): a draft PR is opened for the run, and Part B waits for it.
- Nits (10): fixed in the plan or code: `Story last updated` bumped; step 3 test names and the file table (`.gitattributes`, `ProcessTestApplication.java`,
  `SorComments.java`) brought in line; the copy check also catches `.xlsx`; the CPT image property name confirmed in the starter metadata. Reported, not
  resolved: spec.md says the skeleton has the `workpack` table only (L5), Jira and the plan use the full V1 (Jira wins). Left open: Dockerfile runs as root;
  no compose healthcheck for bpa-app; `../models` as a resource root; `mvnw.cmd` mode 100644; CPT logs unexpected-error lines during green runs.
- Not verified by the reviewer: test-first failing runs (tests and code landed in one commit, 1a1b9b4); CI; `docker compose up -d --build` from clean (only
  `/actuator/health` UP on the running stack); Flyway against a pre-populated local `bpa` schema.

### BPA-43 at 2ebb550, 30 Oct 2026 (qa-reviewer, review 2 of 2: whole Task, focus Part B and the Q13 model fix)
- Code: 0 BLOCKER, 6 Important, 8 Nits. Reviewer reran `AuthApiTest`, `IdleSessionTest` and `PersonaSyncProfileTest` in `eclipse-temurin:21-jdk`: 12 tests,
  0 failures. Probed the running stack: anonymous `/me` 401, empty login body 400 problem, wrong password 401 problem, anonymous `GET /error` 401.
- Important (6):
  - Login errors other than a wrong password reached the caller as 401 and React showed "Wrong username or password": fixed, 503 problem, declared,
    tested (backend and React), `/error` permitted.
  - `bpa-service` holds RESOURCE `CREATE` on `*` (ASSUMPTION), wider than S25's runtime calls: open, for Faraz and Ahsan (accept, or deploy with
    another identity).
  - No ASSUMPTION or contradiction commented in Jira: comments drafted for Usama's yes (RESOURCE CREATE; persona usernames and fields; Q13; spec.md L5).
  - CI has not run: open until the PR runs it; the Part A gate departure is recorded in the plan for Ahsan.
  - Plan files table out of step: fixed (profile yml files "not needed (as built)", `.gitkeep` listed, `intent/README.md` regenerated).
  - Q13 changes `models/` and BPA-6's model contract: open, Ahsan to accept in the PR; BPA-6 to be told (Jira comment drafted).
- Nits (8): fixed: CSRF token renewed at login and cleared at logout; 403 test asserts the group reason; logged-in POST without token tested;
  session change at login tested; login 400 declared; login groups sorted; check 4 sends strings (ADR 0006). Documented: the sync never removes
  memberships or users. Left: `updateAuthorization` branch untested; job activation in checks 4/5 may lock another instance's job; Vite port in
  the proof; Dockerfile root and no healthcheck (carried); `bpa-service` and `demo` can open portal sessions.
- Not verified by the reviewer: full `./mvnw -B verify` (integration classes per the author's run), CI, React in a browser, test-first failing runs
  (tests and code in one commit, 70ccf24), the Camunda-outage path end to end, FEEL behaviour of the new output mappings when the variable is absent.

### BPA-44 at b12f100, 2 Nov 2026 (qa-reviewer)
- Code: 0 BLOCKER, 1 Important, 3 Nits. Reviewer read the code (no JDK, no Maven); no test was run.
- Important (1): `FlywayBaselineTest` asserted 31 tables, V1 now has 30: fixed (30), plan updated.
- Nits: `App.test.tsx` assertion relied on the username appearing twice: fixed (user line and Groups list checked separately). Left: long lines in
  `AuthApiTest`/`Bpa25CamundaChecksTest` after the rename; `BPA43_personaSyncIsIdempotent` counts all `app_user` rows (fine while only the sync writes them).
- Open for Ahsan: `spec.md` row 69, `docs/`, ADR-0005 and closed plans still name `user_role_scope` (Jira's grep criterion has no docs exception);
  a Jira comment or docs item recording that the PO decision of 2 Nov overrides them is still to be made; test-first failing runs not shown;
  local compose run (7 logins, `/me`) not done; backend tests first run in CI.

### BPA-45 at f9a4a37, 2 Nov 2026 (qa-reviewer)
- Docs only: 0 High, 3 Medium (Important), 6 Low. Reviewer read BPA-45, BPA-46, BPA-3 comments 10462/10460 and BPA Sprint 2 in Jira.
- Checks passed: no 09 row and no ADR Decision text changed; history (deciders, closed plans, data-model history) untouched; spec.md
  delivery order matches comment 10462 and the Sprint 2 rank exactly; every "Done" readiness item verified in Jira and git.
- Important (3), all fixed: ADR 0011 still named Usama as OpenAPI owner (dated Notes entry added); plan row for ADR 0015 did not match the
  diff (plan corrected, note moved to a `## Notes` section); spec.md marked Accepted on text edited after the PO's acceptance and one
  PROPOSED marker dropped (status now says "as at 73c85a5, then updated per comment 10462"; marker restored).
- Low (6): fixed: 09 change log now names S20 owner column and L19; plan Status format per docs/04; skeleton line explains full V1;
  ADR 0015 note moved out of Decision. Open for Faraz (plan Q1, Q2): owner of items waiting on Usama; BPA-46 not in a sprint.
- Not verified by the reviewer: CI; `intent/generate-index.sh` rerun (author reran it).

### BPA-46 at 198cca5, 2 Nov 2026 (qa-reviewer)
- Contract only: 1 High, 5 Medium (Important), 9 Low. Reviewer read BPA-46 in Jira and the 14 stories' AC and SOR Notes saved from Jira the
  same session; lint, `./mvnw -B verify` (31 tests) and the frontend build were run by the author, not the reviewer.
- Checks passed: all 20 S20/ADR 0011 endpoints present with a source cited; 20 problem texts = 11 verbatim from stories + 9 x-assumption
  (independently recounted); names and types follow the data model; task API matches S14 and BPA-26 apart from the High.
- High, fixed: the Confirm task's release/decline reason is the process variable `confirmMessage` (BPMN), not `validationMessages`;
  `Task.confirmMessage` added.
- Medium, fixed: 401/403 texts now match SecurityConfig; tags split so no two stories share an interface; drawing-revisions documented as
  CSRF-exempt (x-assumption, BPA-16); `x-assumption` added to the reused TaskForbidden/TaskNotFound texts.
- Medium, answered by Faraz (plan Q1): POST workpacks keeps no body; scope wording proposed as a Jira comment on BPA-46.
- Low, fixed: `x-assumption: true` (reason in `x-assumption-note`); required fields per NOT NULL columns; invented orderings removed; plan
  enum line corrected. Low, left: no `multipleOf: 0.01`; TaskKey and CamundaKey patterns duplicated; Jira BPA-46 still Backlog; reference
  lists have no implementing story (plan Q4); generated validation needs exception handlers in BPA-16 and the 400-text stories (noted in plan).

### BPA-26 at 0cb0940, 4 Nov 2026 (qa-reviewer)
- Code: 0 High, 5 Medium (Important), 7 Low. Reviewer read BPA-26 in Jira (evidence and changelog), the plan, spec.md, the contract's
  task paths, 09 S5/S6/S14/S15/S20/S25/G9 and ADR 0004/0005; no test was run by the reviewer (author: 7 BPA26 failing first with
  404 "No static resource", then `./mvnw -B verify` 38 tests green).
- Checks passed: check order 404/403/409/400 as planned; 403 before any variable read; groups from the session only; CSRF enforced
  on complete; `bpa-service` for all Camunda calls; engine 404 on a second assign mapped to 409; 7 scenarios, 7 tests, names as in
  the Jira DoD; diff inside the plan.
- Important (5):
  - AC "Operate shows project-engineer as the user who completed the task": the audit log and Operations Log name `bpa-service`;
    only the Assignee is the real user (plan Q1). Decided by Ahsan (Build Lead), 4 Nov: met through the assignee; PO to confirm in
    Jira. Open until Faraz answers.
  - ASSUMPTIONs not commented in Jira (check order, read lists, 404 for non-Epic-1 tasks, other states, page limit 100, oldest-first
    sort): all now in plan Q2; Jira comment drafted, posting needs the developer's yes.
  - `workpackNumber` and `confirmMessage` sent as JSON null where the contract says absent: fixed (`spring.jackson.default-property-inclusion:
    non_null`; BPA26_getsOneTask asserts `confirmMessage` is absent).
  - `assertStaysOpen` read eventually consistent storage: fixed (the project engineer completes the task through the API, 204, which
    the engine would refuse on a completed task).
  - Second-complete test covered only the engine-rejection path: fixed (immediate call, then a third call once the search reads
    COMPLETED; both 409).
- Low (7): malformed or above-int64 taskKey gave 500: fixed (404 "Task not found", asserted in BPA26_unknownTaskIsNotFound).
  Variable-scope Javadoc overstated, searches not paged: Javadoc corrected, warning logged when Camunda holds more than a page.
  Transient listener states mapped to 404: fixed (treated as open). getsOneTask did not exercise the read allow-list: fixed
  (declineReason returned, workpackStatus not). Plan inaccuracies: fixed (config key shape, Story last updated, calls); and
  `GET /v2/variables/{key}` was not proved by BPA-25: confirmed 403 for `bpa-service` on the local stack, call removed, the variable
  search uses `truncateValues=false` instead. Left: assign then complete is not atomic (harmless, allowOverride true); a task cancelled
  between the read and the assign is reported as 409.
- Tests strengthened after review (said here and in the PR, L15): BPA26_getsOneTask, BPA26_wrongGroupIsForbidden,
  BPA26_variableNotAllowedIsRejected, BPA26_unknownTaskIsNotFound, BPA26_completedTaskCannotBeCompletedAgain. After the fixes: 7 BPA26
  tests pass, `./mvnw -B verify` 38 tests green.
- Not verified by the reviewer: test runs, failing-first output (tests and code in one commit, 79e617e; the run is in the plan's
  Human-gap log and the PR), CI.

### BPA-6 at 498a708, 4 Nov 2026 (qa-reviewer)
- Code: 0 High, 6 Medium (Important), 14 Low. Reviewer read BPA-6 in Jira (evidence; comments 10378, 10465), the plan, spec.md,
  the contract's workpacks/reference/task schemas, data model §1.2, §1.5, §3.1-3.7, §4.1-4.3, §6.1, the BPMN create path, the form
  spec, 09 S7/S9/S14/S20 and ADR 0006/0007/0013; no test was run by the reviewer (author: 10/11 backend red for the expected reason,
  React import red; then 11/11 BPA6, `./mvnw -B verify` 49, `npm test` 9/9, build clean).
- Checks passed: all 14 AC texts exact in the validator, React field texts the same; D14/D16/D20/D74 rules; find-then-ON CONFLICT
  idempotency; created_by/updated_by/audit username from server-set completedBy (client copy rejected 400); audit_log per business
  column, §6.1 value format, changed_at timestamptz UTC; Double/Integer man hours parsed exactly; reference lists absent-not-null,
  budgetedUnits a number; POST workpacks group-gated with CSRF; corrections jobs failed retries 0 as decided.
- Important (6):
  - Worker validated before the idempotency check, so a retry after a committed save could loop back and drop the next input;
    the rerun test bypassed the worker: fixed (the worker returns the saved Work Pack before any check; BPA6_rerunDoesNotCreateSecondWorkPack
    now runs the job twice through the worker, the retry with other data after Riyadh midnight).
  - Business zone hard-coded: fixed (`app.business-zone`, default Asia/Riyadh, injected; S9, ADR 0013).
  - After a rejected save the portal never showed the returned task without a reload and dropped the entered data: fixed (the task
    list watches for the returned task and reopens it; the screen prefills from the task's variables; new React test in TaskList.test.tsx).
  - The Riyadh boundary rows passed with a UTC implementation: fixed (row added in both tests: 20 Oct rejected at 20 Oct 21:30 UTC;
    React also asserts the date picker's `min`); to be proposed to Jira as an extra Examples row.
  - ASSUMPTIONs not commented in Jira: comment drafted for the developer's yes (plan Q4, Q5, completedBy).
  - Contract still documented the 501 stub: fixed (501 response and sentence removed; `completedBy` documented in CompleteTaskRequest).
- Low (14), fixed: vacuous otherRoles task-list check (an analyst's Create task is now open first); `contains` replaced by exact
  message lists; double message on an unreadable date; tests added for the corrections incident, a client-sent completedBy (400) and
  the audit rows; created_at/updated_at now from the injected clock; React decimal check catches "1e-3"; TaskList now tested.
  Left: stale material phase after a phase row changes (the save step rejects it); Camunda 4xx on start gives 500; completedBy not in
  ADR 0004 (contract updated; ADR note left for Ahsan); leftover instances in the shared test Camunda (classes assert on their own
  keys); 12cc690 red on its own (AuthApiTest fixed in 498a708); form spec key dateToComplete (contract wins); plan Story last updated
  bumped (status change only).
- Tests strengthened after review (said here and in the PR, L15): BPA6_rerunDoesNotCreateSecondWorkPack, BPA6_otherRolesCannotCreateWorkPack,
  BPA6_dateToCompleteBoundary (backend and React), exact message lists in the rejection tests. After the fixes: `./mvnw -B verify` 52 tests
  (WorkPackApiTest 14), `npm test` 10/10, `npm run build` clean.
- Not verified by the reviewer: test runs, failing-first output (tests and code in one commit, 12cc690), CI, SDK default backoff
  vs S7, test order across integration classes, React in a browser.

### BPA-47 at 5758989, 4 Nov 2026 (qa-reviewer)
- Task (frontend structure, docs, skills): 0 High, 2 Medium (Important), 4 Low. Reviewer read BPA-47 in Jira (evidence; comment 10470), the plan,
  spec.md, the old (827a8ba) and new portal code, and every source the two skills cite; ran `eslint .` and `prettier --check .` (both clean); npm test,
  build and `./mvnw -B verify` per the author (12/12, clean, 52).
- Checks passed: DOM, texts, order, polling (500 ms x 10), password clear and error texts unchanged; the moved tests change imports and render wrapper only
  (format-only commit 194a60a has identical tokens); layout and naming as planned; ADR 0004 amendment matches TaskService, SaveWorkPackWorker and WorkPackRepository,
  Decision unchanged; ADR 0017 as briefed; skill citations all real; `.claude/settings.json`, hooks, api/, models/ and backend code untouched.
- Important (2):
  - TanStack Query cache not cleared at logout: a second persona in the same tab saw the previous user's task list until the refetch returned: fixed
    (AuthContext clears the cache at login and logout; new tests/integration/Session.test.tsx, shown failing without the fix).
  - Jira Description ("no router") and estimate (3) still differ from the agreed scope; comment 10470 awaits Faraz: open, recorded as plan Q1 and in the
    PR for Ahsan to accept; plan "Story last updated" bumped (comment only).
- Low (4), fixed: catch-all `Navigate` rewrote non-root URLs (now the portal renders at any URL, URL kept; tested); awaited task-list refetch after a
  completion (no longer awaited); `@types/node`, `USER_TASKS` and the package.json description added to the plan / updated; `taskScreens` lookup now
  own keys only (`screenFor`).
- After the fixes: `npm test` 14/14, lint, format:check and build clean; `./mvnw -B verify` 52 (no backend change).
- Not verified by the reviewer: test, build and Maven runs; CI; the brief's exact ADR 0004 wording; the browser run.

### BPA-7 at d91ef06, 4 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium (Important), 8 Low. Reviewer read BPA-7 in Jira (evidence; comment 10379), the plan, spec.md, the
  new-job-worker skill, backend/CLAUDE.md, data model §1.2, §5.5, §6.1, V1 (hour_journal_header, workpack_phase), the contract
  (hour-journal-headers, HourJournalHeader, WorkPackNotFound, InvalidWorkpackNumber, Forbidden) and the BPMN create/update/sign-off
  path; no test was run by the reviewer (author: 7 BPA7 red for the expected reasons, then 7/7 green, `./mvnw -B verify` 59).
- Checks passed: SUM in SQL exact (150.5 + 249.5 = 400, 0.01); ON CONFLICT then SELECT ... FOR UPDATE safe for racing retries;
  locked header never written; audit values in §6.1 form, audit columns not logged, times from the injected clock, users from
  completedBy else bpa-service; worker per the skill (autoComplete false, Camunda default retries, no Work Pack -> incident);
  403 before the parameter check; 404 problem text exact; 400.00 is a valid JSON number; 7 scenarios, 7 tests, names as in the
  Jira DoD; diff inside the plan.
- Important (3):
  - Lock stand-in terminated ServiceTask_EvaluateReleaseInputs, which breaks once BPA-8 moves the token on: fixed (the stand-in
    terminates whatever is active and retries; BPA-8 re-check in the plan and test).
  - Audit rows and created_by/updated_by not asserted: fixed (insert rows, the 400 -> 450 update row, no row on an UNCHANGED or
    LOCKED re-run, created_at/changed_at from the clock, the locked re-run's job completion).
  - ASSUMPTIONs and the "group and scope" contradiction not commented in Jira: comment drafted for the developer's yes.
- Low (8): missing workpackNumber gave Spring's 400 text: fixed (InvalidWorkpackNumber; new non-scenario test
  invalidOrMissingWorkpackNumberIs400). "No Confirm task" assertion vacuous and not polled: polled, and the BPA-9 re-check says
  when it gains meaning. BPA-23 and BPA-9 re-checks imprecise: fixed (table/column named; release-Ready data; keep the locked
  re-run). otherRoles thin: fixed (403 problem body; time-method-analyst 200). Plan Risks wrong: corrected. Left: Jira still
  Ready (Ahsan moves statuses); worker fetches all variables (as SaveWorkPackWorker); rerun calls handle directly (skill pattern).
- Tests strengthened after review (said here and in the PR, L15): BPA7_headerIsCreatedWithEstimatedManHours,
  BPA7_headerIsNotDuplicatedOnRerun, BPA7_headerFollowsCorrectionsWhileDraft, BPA7_headerIsLockedOnceReleased,
  BPA7_otherRolesCannotReadHeader.
- Not verified by the reviewer: test runs, failing-first output (tests and code in one commit, d91ef06; red run used an
  uncommitted stub), CI, the local-stack run, Spring's missing-parameter text, SDK fail-on-exception with autoComplete false.

### BPA-23 at de8af72, 5 Nov 2026 (qa-reviewer)
- Code: 0 High, 7 Medium (Important), 9 Low. Reviewer read BPA-23 in Jira (evidence, changelog; comment 10390), the plan, spec.md,
  data model §4.1-4.3, §6.1, §6.3, V1, the BPMN corrections path, Form_ConfirmWorkPack.form, both skills, ADR 0017, frontend/CLAUDE.md
  and the frontend-design SKILL.md; no test, build or browser run by the reviewer (author: backend red 7/8 for the expected reason,
  green 8/8 + BPA-7 8/8 on the real step, `./mvnw -B verify` 67; React red on import, `npm test` 18/18; lint, format, build clean).
- Checks passed: AC texts exact; Draft check, BPMN error and non-Draft incident (retries 0); phases in place (F13); §6.1 audit values;
  clock and completedBy; outputs on both paths (plain-number manhours, string ids); temporary incident and its BPA-6 test removed and
  said; BPA-7 helper only changed; CreateWorkPack unchanged after extraction; styling changes no role, label or text; contrast AA,
  focus visible, reduced motion, small screens.
- Important (7):
  - Material matching trusted client ids and input order: fixed (two passes, duplicate id refused).
  - Retry idempotency untested, D20 re-check after midnight: fixed per Ahsan's rule (an unchanged target completes without re-checking);
    new test correctionRetryAfterMidnightCompletesWithoutRechecking.
  - Most correct() branches untested: fixed (multiChangeCorrectionIsAppliedInPlace, exact audit set incl. delete rows).
  - BPA23_noCorrectionAfterRelease asserted only the stand-in: fixed (non-Draft incident asserted inside it); stand-in said in the PR.
  - Portal-wide redesign outside the item's AC: Ahsan's decision, said in the PR and the BPA-23 Jira comment.
  - ASSUMPTIONs and decisions not in Jira: BPA-23 comment drafted for Ahsan's yes. The proposed CLAUDE.md rule is not taken
    (Ahsan's choice).
  - Plan design log uncommitted; spec.md order; files table: log committed, files table completed; spec.md left as it is (Ahsan),
    the order agreement stays in the plan.
- Low (9): CSS :not() specificity: fixed. Job tag lacks the number: plan wording matches the build. Return reason visible label:
  added "Returned:". No remove-line control: noted for the PO. Material order: created_at, id. Deferrable wording: fixed.
  CamundaSteps wording: fixed. Story last updated and plate hex: fixed. Q1 date item: dropped.
- After the fixes: `./mvnw -B verify` 68 (ConfirmWorkPackApiTest 9); `npm test` 18/18; lint, format, build clean.
- Not verified by the reviewer: test and build runs, CI, the browser render, the local-stack run, the flaky BPA-6 run.

### BPA-8 at 7c33be6, 5 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium, several Low. Reviewer read BPA-8 in Jira, the plan, spec.md and the diff; it ran no tests (Docker needed).
  Author's runs: red 10 timeouts + 1 stub throw (1e1b0a3), green 11/11 and `./mvnw -B verify` 79; React 20/20; local stack Ready and both
  Not ready paths through the API (return to Confirm 2.6 to 3.3 s).
- Checks passed: all 11 test names equal the Jira DoD list, one test each, the outline's rows in one test; the worker and repository match
  the SOR Notes (materialsReserved, drawingApproved); read-only, so idempotent; DMN, seed and migrations unchanged (PO decision 5 Nov);
  the worker excluded in ProcessTestApplication; scope is BPA-8 only; scenario 7 only passes if reservations are keyed by drawing,
  scenario 10 only if "any" or "oldest" revision is not used.
- Medium (3):
  - React test named as the backend scenario but asserting the drawing reason: fixed (BPA8_returnedReleaseReasonShowsOnConfirmScreen); plan updated.
  - The Superseded filter was untested (all 11 tests passed without it): fixed (newest revision C Superseded in the As-Built test; only-Superseded
    case in the no-revision test); a mutant without the filter fails the As-Built test.
  - registered_at ties were nondeterministic: fixed (higher revision letter wins, ASSUMPTION in the plan and Javadoc).
- Low: vacuous true for a Work Pack with no material lines (D20 says none; noted in the plan). confirmMessage cleared when Ready and "Confirm no
  longer open" were unasserted: added (scenario 8 and 1). Plan "one React test": corrected to two. Story last updated: refreshed (status
  moved to In Progress only). D65 cite: D24 added. Restore of the seed is not asserted: kept (throwaway DB; no later test depends on it).
- After the fixes: ReleaseCheckApiTest 11/11; `npm test` 20/20; format clean.
- Not verified by the reviewer: test runs, CI, the local-stack run, the combined-run Confirm flake (BPA-23 note).

### BPA-9 at c99921c, 5 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium, 7 Low. Reviewer read BPA-9 in Jira, the plan, REVIEW.md and the diff; it ran no tests (Docker needed).
  Author's runs: red 6 of 8 SignOffApiTest and 3 of 4 TaskValidityTest failed, 6 React tests failed (a84bec2); green SignOffApiTest 8/8 alone,
  BPA-7 re-check 8/8 and BPA-23 re-check 9/9; `npm test` 27/27, lint, format, build clean; local stack decline, send back, confirm again and
  approve through the API (Released, Header locked, two release_signoff rows, instance at Schedule Work Pack).
- Checks passed: the 6 scenario tests named as in the Jira DoD, each asserting its Gherkin; the backend re-check runs after 404, 403, 409 and
  the allow-list 400 and before assign and complete; `completedTaskKey` is set from the task, on no allow-list, and ignored by the other
  workers; ON CONFLICT (task_key) first; `signed_off_by` from `completedBy`; release and lock in one transaction; the decline text comes from the
  job and Ready clears it; the widened read list is reachable only by project-engineer; ADR 0004, openapi text and examples match the code;
  no BPMN, DMN or migration change; the BPA-7 and BPA-23 re-checks keep every assertion.
- Medium (3):
  - Plan header `Story last updated` older than Jira `updated`: fixed (changelog shows only the status move and an assignee change; recorded).
  - Files in the diff not in the plan (signOffMessages.ts, workpacks/index.ts, global.css incl. a global textarea rule, openapi examples): fixed
    (listed in the plan).
  - Worker tests too weak (no missing completedBy or completedTaskKey, no declined re-run output, no non-Draft rollback): fixed (three tests
    added; each checked to need the code it tests).
- Low: audit `signed_off_at` could carry nanoseconds that the column drops: fixed (both use microseconds). An approval that finds the Header already
  locked passed silently: now logs a warning. React tests asserted `onDone` without waiting: fixed (`waitFor`). Helper imports in CamundaSteps: fixed.
  Reason state kept across Approve then Decline (harmless; nothing sent when Approved): left. Empty tables show no empty-state text: left.
  The ASSUMPTION texts and the Approved-with-reason rule need the BPA-9 Jira comment before merge: drafted for Ahsan (not posted).
- Not verified by the reviewer: test runs, CI, the red states, the local-stack run, the browser, `TaskScreenShell` alert and focus behaviour
  (shared code, BPA-23).
- After the review (BPA-9, Ahsan's decision 5 Nov, not reviewed by qa-reviewer): a test-only `application.properties` sets the Camunda job lock to PT10S,
  because the first test of SignOffApiTest failed in every full run (local and CI) from a job locked to a closed client for the default 5 minutes.

### BPA-11 at 5597c1e, 5 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium, 4 Nits. Reviewer read BPA-11 and its two comments in Jira, the plan and the diff; it ran no tests (Docker needed). Author's runs: red
  14 of 15 ScheduleApiTest, 6 of 7 ScheduleValidatorTest and 6 of 6 React tests failed (41e8b1d); green ScheduleApiTest 16/16 and ScheduleValidatorTest 7/7 alone, full
  `./mvnw -B verify` 117 tests, 0 failures, `npm test` 33/33, lint, format and build clean; local stack with the real Riyadh clock (look-ahead 200, 404 and 400; Analyst 403;
  a start before today + 7 and an end before the start returned with the messages; a valid schedule saved by production-planner; the instance at Generate Workpack print).
- Checks passed: the 9 scenario tests named as in the Jira DoD, each asserting its Gherkin; the validator order and the once-only lead-time text; the 27 and 28 Oct boundary
  through the real process; today from the injected Clock and the business zone; the worker order (completedBy, existing schedule, Released, dates); ON CONFLICT on
  workpack_id and audit rows only for a new row; the look-ahead API (200 with absent dates, 404, 400, 401, only the Work Pack, drawing and three dates exposed); the data-model
  variable names; strict "late" comparison; the widened read list reachable only by production-planner; Jira `updated` equal to the plan's date (no drift).
- Medium (3):
  - The Riyadh-versus-UTC row promised in the plan Risks was missing (a mutant using the UTC day survived): fixed (a test with the clock at 22:00 UTC on 20 Oct).
  - An unreadable date skipped the validator, so other rules were lost (start unreadable and end 27 Oct returned only the bad-start text): fixed (every rule runs on what can be read; tests for three
    combinations).
  - The unreadable-date texts and test were written with the worker, and Q2 and the Files list were incomplete: said in the plan and the PR, Q2 and the file list completed, the texts go to Khitaba.
- Nits: a failed look-ahead call, a one-day-late end and a missing plan date had no test or text: tests added, "Not set" shown. The two panels have no headings and no live announcement for a failed
  look-ahead: left (acceptable; the date inputs have labels).
- Not verified by the reviewer: test runs, CI, the browser, the red states, spec.md and data-model sections in full.

### BPA-10 at 7f99ff5, 5 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium, 5 Low. Reviewer read BPA-10 in Jira, the plan, S1/S3/S4, ADR 0004, data model 4.5 and 6.1 and the diff; it ran no tests (Docker needed). Author's runs: red PrintApiTest 12 of 12,
  WorkPackPrintRendererTest 6 of 6, React 5 of 6 (4be7b68); green PrintApiTest 12/12 and the renderer 6/6; the full `./mvnw -B verify` (136 tests) found one failure, the BPA-11 test that
  expected the process to wait at the print step (re-checked, ScheduleApiTest 17/17); React 41/41; on the local stack the print of WP-000013 fetched as time-method-analyst (200, application/pdf,
  inline filename) and page 1 rendered to an image and read.
- Checks passed: the 8 test names equal the Jira DoD list and each asserts its Gherkin (exact Content-Disposition, the 404 text, 403 for project-engineer, AwaitingFile, one print per Work Pack);
  the worker and repository (existing print first, ON CONFLICT, one transaction, audit with `sha256:<hex>` per A3, state only when empty, faults for unscheduled); the renderer (dates and /ID from the
  instant, embedded DejaVu Sans with its licence, English only, Thymeleaf XML mode with th:text only, no external resource, man hours as entered); the contract addition follows the spec.md rule and
  leaks nothing; pom pins; the BPA-11 test edit is a real re-check.
- Medium (3):
  - A HEAD request bypassed the group rule (the matcher was GET only): fixed (all methods) with a test.
  - The determinism test could pass with a wall-clock leak at second precision: fixed (1.1 s between renders, /ID and ModDate compared).
  - Scenario 1 and the renderer test used a bare `contains` (the date to complete and planned end are both 06 Nov in the AC): fixed (each value next to its label; the unit test uses different dates).
- Low: worker mutation gaps (the existing-print check, the state guard, the not-Released branch): tests added; blob URL not released after a failed fetch and an unhandled rejection on a network
  error: fixed with tests; plan header and Files list: updated; unused import: removed. Left: two quick clicks on Print PDF may show the earlier response (minor); no loading text while the list
  loads; the new PDF is not announced to screen readers and focus does not move to it.
- Not verified by the reviewer: test runs, the layout, the browser (the iframe), whether CSP or frame headers affect a blob iframe, Maven Central latest for 1.1.108 (resolves locally).

### BPA-12 at 40f8a2f (plan notes ea8b845), 6 Nov 2026 (qa-reviewer)
- Code: 0 High, 5 Medium, 9 Low. Author's runs: red AssignmentFileApiTest 21 of 21, reader 7 of 8, template 4 of 4, React 7 of 8 (7ea3734); green API 21/21, full `./mvnw -B verify` 172 tests, React 51/51;
  local stack through the API with a real `.xlsx` (routed, same file again, unknown Work Pack, 403, CSV, template, the BPA-22 incident).
- Medium (5):
  - A non-engine exception from the correlate call left the claim and returned a 500: fixed (any failure undoes the claim; the next Work Pack is still sent), with a unit test.
  - Mutation gaps (D73 before state, a claim lost to a concurrent upload, the compensation paths): `AssignmentFileServiceTest` added.
  - No row cap, zip limit or log for unreadable files: 5,000-row cap ("File has too many rows", ASSUMPTION), POI entry-size cap, debug log, tests.
  - ASSUMPTIONs not yet commented and Remarks maximum 250 not enforced: ASSUMPTION comment text for Khitaba prepared; the Remarks rule is BPA-22's.
  - A read timeout after Camunda correlated could show a false "Not processed": noted in the plan, no change.
- Low: attachment name sanitised (fixed, test); `Accept: */*` untested (test added); Upload not disabled while in flight and generic upload errors (fixed, tests); left: CSV formula injection (PO call),
  trailing-slash path, file input not cleared after upload, the Work Pack outcome shown inside the Outcome cell; plan file list and `updated` drift (plan updated).
- Not verified by the reviewer: test runs, CI, the browser.

### BPA-22 at 69c0d1d, 6 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Medium, 6 Low. Reviewer read BPA-22 in Jira, the plan, the AC (13 scenarios) and every main and test source in the diff; it ran no tests (Docker needed). Author's runs: red (6131a83) 16 new process tests, 7 re-checked
  BPA-12 tests and 7 validator tests failed for the expected reason (rows stayed "Pending", instance at the placeholder); green 38 process tests, validator 7/7, full `./mvnw -B verify` 207 tests; local stack through the API with real `.xlsx`
  files (mixed file Assigned plus unknown Worker, state Assigning, BPA-14 incident; an all-rejected file back at the catch event, then a corrected file assigned).
- Checks passed: the 13 test names equal the Jira DoD list and each asserts its Gherkin (texts, the outline rows, gateway No count, instance back at the catch event, the single audit row); created_by from the uploader (D63), audit
  rows with old value null, the injected Clock; ON CONFLICT key equals the schema UNIQUE; schema CHECKs match the validator; the BPA-14 placeholder follows the skill; the BPA-12 test changes are not weakened beyond "Pending or Assigned";
  the lock is taken before the Pending read.
- Medium (4):
  - A false return from `assign()` was ignored and the row read "Assigned": fixed (the job fails and rolls back, no invented rule), with a test.
  - Plan Q3 (a resent all-rejected file reads "File already processed") was not tested: fixed (scenario 13).
  - Hours parsing and rule-order mutations survived (`1E3`, `+5`, Unicode digits, a no-break space, hours versus remarks): hours are plain decimals only (ASSUMPTION Q5), tests for each.
  - Plan file list and Q-list drift: updated.
- Low: retried job with no Pending row only logged nothing (log added); a retried all-rejected file untested (test added); no concurrency test for FOR UPDATE (noted in the plan); scenarios 3 and 13 did not assert state or audit
  unchanged (added). Left: `settled()` polls up to 60 s and the class takes about 6 minutes of Work Pack set-up (the plan's risk); instances left at the BPA-14 incident accumulate in the shared Camunda (harmless).
- Not verified by the reviewer: test runs, CI, the local-stack run, the browser.

### BPA-14 at 0058d5e, 9 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Medium, 9 Low. Reviewer read BPA-14 in Jira, the plan, the AC (6 scenarios), the schema and every main and test source in the diff; it ran no tests (Docker needed). Author's runs: red (0238dd3) 17 of 49 failed for
  the expected reasons (no Lines created, the stub answered 200 for 404 and 400, the re-checked tests found the instance still at the Lines step); green the three process classes 49/49 and the full `./mvnw -B verify` 226 tests; local
  stack through the API with a real `.xlsx` (three Lines for E1021, E1099 and E1150, none for the rejected E9999, 18 audit rows, ppc-team and supervisor 200, production-planner 403, unknown Work Pack 404, `WP-12` 400, the
  instance at ServiceTask_CreateDigitalTimesheets with "built by BPA-15").
- Checks passed: the 6 test names equal the Jira DoD list and each asserts its Gherkin; the re-checked BPA-12 and BPA-22 assertions were not weakened (constant, method and incident-text renames only); the security rule has no
  HTTP method so HEAD is covered, is decided before the controller (a 403 reveals nothing about a Work Pack), and sits before `anyRequest().authenticated()`; the re-run is idempotent (ON CONFLICT with RETURNING-driven audit, one
  transaction); the BPA-15 placeholder follows the skill and is excluded in `ProcessTestApplication`.
- Medium (2):
  - `intent/README.md` was truncated in the commit (nine rows dropped): the generator run was cut short when the command was stopped; regenerated, it differs from main by the BPA-14 row only.
  - Nothing proved the snapshot rule against a re-run (a `DO UPDATE` mutant passed everything): the snapshot test now runs the job again after the master changed.
- Low: the header-missing branch, scope (`WHERE workpack_id`), read ordering and the trailing-slash path had no test: tests added (some passed on first run); the "no Line for E9999" assertion was a tautology and the audit counts
  used the whole table: fixed; the audit test checked 4 of 6 columns and not the time: all six and `changed_at` now; the insert lacked an order for concurrent jobs: `ORDER BY a.worker_id`; plan header and file list: updated.
  Left: the 403 of scenario 6 was not seen red (it failed in its set-up; the other-role tests exercise it green); no real two-thread concurrency test (theoretical, not a defect).
- Not verified by the reviewer: test runs, CI, the local-stack run, the browser.

### BPA-15 at 01e3fac, 9 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Medium, 7 Low. Reviewer read BPA-15 in Jira, the plan, the AC (9 scenarios), the schema and every main and test source in the diff; it ran no tests (Docker needed). Author's runs: red (e9fe490) 29 of 69 failed for the expected reasons
  (the process never reached EndEvent_WorkPackAssigned, the stub answered 200 for 404 and 400); green the four process classes, then the full `./mvnw -B verify` 246 tests; local stack through the API with a real `.xlsx` (three time sheets with the coding from
  A-2201, none for the rejected E9999, no daily lines; supervisor 200, ppc-team and production-team 403, unknown Work Pack 404; Assigned with the two-step audit trail; the end event completed with no incident; an A-2299 Work Pack with E1150 gave a time sheet
  with no CBS code or cost centre).
- Checks passed: the 9 test names equal the Jira DoD list and each asserts its Gherkin values; the CI-failure fix of BPA-22's retried-job test is sound (waits for the end, counts only this Work Pack's `worker_assignment` audit rows; the plan's "80 vs 86" is
  the six rows of one BPA-14 Line); data model 5.7 (unique key, NOT NULL columns, Draft, no daily lines); nine audit rows per sheet (seven when blank) by the uploader with the clock's instant; the one `@Transactional` method locks the Work Pack so two jobs
  serialise; the rule is supervisor only on every method and is decided before the controller.
- Medium (4):
  - The re-run test did not catch dropping the `assignment_state = 'Assigning'` guard (a second state audit row): it now checks the state audit rows and `updated_at`, and a re-run with the state still Assigning is tested.
  - Several branches survived mutation (NO_LINES, a named state in the refusal, the Open filter, the state update scope): tests added.
  - A retry failed once the Lines were Closed although the time sheets existed: fixed (D65).
  - The BPA-12 "nothing changes" assertions were always true after an end: removed, the duplicate guard stays proved by the claim.
- Low: BPA-22's state audit rows are asserted in any order (the fixed clock gives both one instant): left; the `ReleaseCheckApiTest` whole-table audit count: scoped; hand-edited seed rows are restored from the read value: fixed; stale comments: fixed; instances left at
  the BPA-14 and BPA-15 steps are not cancelled between classes (noise, not failure) and non-GET methods as supervisor are not tested: left.
- Not verified by the reviewer: test runs, CI, the local-stack run, the browser, that `variable()` in AssignmentFileApiTest still returns `assignmentFileId` after the instance has ended (the test passes locally).

### BPA-13 at d50f3f9, 9 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Medium, 9 Low. Reviewer read BPA-13 in Jira, the plan, the AC (11 scenarios), the BPMN, the schema and every main and test source in the diff; it ran no tests (Docker needed). Author's runs: probe of Camunda's replacement message (second correlate while
  active: 404 NOT_FOUND, no second instance); red (4f7562d) planner 6 of 6, 4 new upload tests and 12 of 14 process tests failed for the expected reason ("Replacement is not available yet", no reassignment end), two passed against the old code (the Assigning and Replacing rejections, BPA-12's);
  green the new class 14/14, BPA-14's and BPA-15's classes unchanged, then the full `./mvnw -B verify` 275 tests; local stack through the API with real `.xlsx` files (applied replacement, rejected replacement, duplicate file; both end events completed, no incident).
- Checks passed: every scenario's text and value matches the AC; the decision table matches the code (unchanged hours write no history but update remarks and file, history hours only, planner order, `compareTo`); the worker's `FOR UPDATE` against the upload's compare-and-set is sound under
  READ COMMITTED; the message variables and the gateway condition match the BPMN; the BPA-14 and BPA-15 refactors preserve behaviour by reading and by their unchanged tests.
- Medium (4):
  - Decision-table cases and audit assertions were untested (Q1, Q2, Q3, a kept Worker left alone, deletes, history, Line and sheet status, the uploader on new Lines): tests added.
  - The re-add scenario did not wait for its own second instance: `awaitReassignmentEnd(wp, end, n)`.
  - A failing undo could leave a Work Pack in Replacing and stop the loop: each undo is isolated and logged; the application-stops-in-between window is a known limitation in the plan.
  - The undo was not tied to its file: it only runs while the file's rows are still Pending; two residual cases are recorded in the plan.
- Low: stale comment fixed (the ADR 0009 line left for its owner); the plan header refreshed; the probe now completes its leftover instances; a weak negative assertion strengthened; lock order made deterministic. Noted, not changed: the 404 always reads "already in progress", D73 blocks going back to an earlier
  file's exact bytes, the short window before the instance ends, result rows not audited.
- Not verified by the reviewer: test runs, CI, the local-stack run, the browser, `coalesce(?, a.created_by)` with a null parameter (it works in the unchanged BPA-14 and BPA-15 tests).

### BPA-16 at d99e502, 10 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium, 8 Low. Reviewer read BPA-16 in Jira, the plan (header matched Jira `updated`), the AC (12 scenarios) and the diff; it ran no tests. Author's runs: probe of the group member read as `bpa-service` (200 with an empty list without GROUP READ, the member with it, no USER READ
  needed); red (d2943ad) 15 of 16 failed with 403 (path not open, no endpoint), one passed at once (`BPA16_noticesNeedALogin`, 401, named in the PR); green after the build 16 of 16 and the mail-down class; first run found the test databases had no `app_user` rows (seeded from `personas.yaml`) and the mail
  spy counted 12 sends for 6 attempts (counts only the worker's own `send(SimpleMailMessage)`); full `./mvnw -B verify` 302 tests; local stack: 201, 200 "Revision already received", 404, 400, two emails in Mailpit with the Riyadh time, own notices only (also with `?recipientUsername=`), instance
  completed, and with Mailpit stopped 2 incidents on SendTask_NotifyRecipients with all in-system notices stored.
- Checks passed: all 12 test names exist and each asserts its AC; the CSRF exemption and `permitAll` are limited to POST on `/api/v1/drawing-revisions` (another POST with a session still needs the token, GET still needs a login); the message is correlated inside the transaction (a failed send gives 503 and records
  nothing; `ON CONFLICT DO NOTHING` serialises concurrent duplicates); `find-revision-recipients` is read-only; `send-revision-notice` is idempotent (unique key, `emailRecorded`); notice rows are audited once per inserted row by `bpa-service`; GROUP READ is on the two groups only; times use the injected zone.
- Medium (3):
  - The plan's ASSUMPTIONs (Q1 to Q5) are not yet in Jira: drafts shown to Ahsan, posted on his yes (CLAUDE.md write-back rules).
  - `BPA16_supersededRevisionNotInCopyIsLogged` depended on test order (DWG-118 revisions of other tests, B left Superseded by scenario 1): `@BeforeEach` now keeps only A and B on DWG-118 and sets B to IFC, and the test asserts that no revision is Superseded, as the AC says.
  - The mail starter adds a health indicator: with the mail server down `/actuator/health` (public) answered 503 (new test `BPA16_appStaysHealthyWhileMailIsDown`, red first); `management.health.mail.enabled: false`.
- Low: stale contract text ("today's SecurityConfig would answer 403") corrected; comment on the one-page member read; the mail-down test cancels its instances in `finally`. Noted, not changed: the BPMN documentation of ServiceTask_FindRecipients is stale (department and project role; the story says groups), a model change for Khitaba and
  Faraz; the unknown-status check reads the generated enum's message (`BPA16_unknownStatusIsRejected` would catch a change); `RevisionFlow.instancesFor` searches 1000 variables (works today); the correlation key `drawingRef/revision` is ambiguous if a part contains "/"; a commit failing after a successful send leaves an
  instance with no recorded revision (D365's retry gets 503 until it ends); the open endpoint accepts any text for the revision label (S28).
- Not verified by the reviewer: test runs, CI, the local-stack run, whether the mail-down incident text reads well in Operate.

### BPA-80 at bdb3181, 11 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Medium, 10 Low. Reviewer read BPA-80 in Jira (and comment 10516), the plan, the whole diff, the root `.dockerignore`, `application.yml` and the BPA-43 plan; it ran no Docker and took the proof from the plan. Author's runs: red first (nothing on :3000, no `frontend` service); image build (context 420 kB, vite build inside); a fresh clone of the branch with `.env` from `.env.example`, project `bpa80scratch`,
  `docker compose up -d --build`; the proof script through :3000 only: 7 personas (401, login 200, `/me` shows the user, logout 204, 401), CSRF 201 with the token and 403 without, deep links 200 `index.html`, `/api` paths never `index.html`, `Set-Cookie` identical to the app's own, uploads (2 MB, an ordinary .xlsx); `bpa-app` moved to a new container address (.7 to .9) and nginx followed with no restart
  (a first attempt got the same address back and proved nothing). The mistake with the branch is in the plan's build notes.
- Checks passed: location precedence (`/api`, `/assets/`, `/`), the resolver variable passes the URI unchanged, header and cookie pass-through, the Dockerfile-specific ignore file, `main` equal to `origin/main`, four commits on the branch with the plan first, no change to Vite, `package.json`, `src/` or the backend.
- Medium (3):
  - CI is not yet proven (no PR at review time) and CI does not build the image: the PR is read for its checks before I say green; Q7 left for the PO.
  - Plan questions Q1 to Q7 open (Q3: no image tag or registry, against comment 10516; Q4: BPA-43 plan Q11 says no compose frontend until the showcase): recorded in the plan and carried to the PR.
  - `frontend` now builds with plain `docker compose up -d --build`: a failed portal build stops the whole stack for backend-only work. Recorded with the options (compose profile, CI build); not changed.
- Low, fixed: `server_tokens off`; `Connection ""` upstream; the upload-limit comment overstated what was proved (now 7 MB and 9 MB tested); "BuildKit required" note; README says use `localhost` and warns of the cold-start 502. Recorded, not changed: published on all interfaces (new Q8: `127.0.0.1:3000:80` is a PO decision), no security headers, prefix match on `/api`, SPA fallback for missing files,
  tags not digest-pinned, `COPY frontend/` re-runs the build when `nginx.conf` changes, the README line "first run builds bpa-app and the portal" (`up --build frontend` also rebuilds `bpa-app`).
- Not verified by the reviewer: Docker runs, the exact tags, CI, a browser.

### BPA-81 at eed6388, 11 Nov 2026 (qa-reviewer)
- Code: 0 High, 0 Medium, 8 Low. Reviewer read BPA-81 in Jira (and comment 10517), the plan, ADR 0013, 09 S9, S27 and the diff; it could not run the tests (the repo path has a space; the known `subst S:` work-round) and relied on the author's runs. Author's runs: red first (20 of 21 failed for the expected reasons, one guards the default); green after a fix to the malformed-value message (the date parser's own text had become
  the root cause); 21 of 21; no change to any of the 14 clock-replacing test classes; full `./mvnw -B verify` 324 tests, 0 failures; `docker compose config` renders `local` and an empty date by default and `local,qa` plus the date when set. After the review fixes 22 of 22.
- Checks passed: `ChronoUnit.DAYS.between` on the business-zone date is right across midnight, year boundary, leap day and negative offsets; strict ISO parsing refuses 2026-02-30, 2026-1-1 and a datetime; with the variable set and no `qa` it is not parsed; empty or blank counts as unset without a log; the bean name `clock` and its type are unchanged, so the tests' `@Primary` clock still wins and
  `ClockConfig` builds without effect in the 14 classes; the plan's risks (the portal's `todayInRiyadh()`, DB-side `now()`, engine time, S27) are accurate.
- Low, fixed: a test flake at Riyadh midnight (the date was read a few milliseconds after start-up); the unproven "rolls on after midnight" claim (new test); the Javadoc did not say the offset is exact only without DST; `.env.example` did not warn that a shell variable overrides `.env` or that `BPA_PROFILES=qa` alone drops `local`; plan header refreshed to Jira's current `updated`, the Proof and Build notes added.
- Low, recorded not changed: no WARN for "qa active, no date set" (the plan says unset is silent); a QA stack running past midnight rolls past the set date; data across restarts with different dates can look out of order; the README or ADR 0013 line and the portal's browser date (plan Q7, Q6) are decisions for the PO and Ahsan.
- Not verified by the reviewer: test runs, CI, the manual compose check.

### BPA-82 at 69d6de4, 11 Nov 2026 (qa-reviewer)
- Code: 0 High, 1 Medium, 6 Low. The reviewer could not read Jira (the repo MCP needed sign-in), so it reviewed against the task text, the plan, REVIEW.md and CLAUDE.md; it ran the frontend tests (39 pass) and could not run the backend test, the red-first claim or CI. Author's runs: red first (backend 2 of 3 with 404, frontend 3 of 17 for the expected reason, two guard tests pass at once); green after the build and the review fix; frontend 56 of 56, `tsc`, ESLint, Prettier clean; full `./mvnw -B verify` 328 tests, 0 failures; manual compose check with `BPA_CLOCK_TODAY=2026-12-01` through the portal's origin answered 2026-12-01.
- Checks passed: no other portal "today" reader (the schedule screen has no local past-date rule; backend rules use the injected clock and zone, as the controller does); the new path falls to `.anyRequest().authenticated()` (401 without a session, any group), GET only so CSRF is untouched; `refetchOnWindowFocus: true` overrides the app default as intended; the 21:30Z boundary test is deterministic.
- Medium, fixed: while the query was pending the screen used the browser date, so with a later QA date a fast click passed locally and was refused by the server. Now no minimum and no local past-date check until the first answer; a failed call still falls back to the browser date (ASSUMPTION, plan Q2).
- Low, fixed: the fallback test could not go red (now waits for the minimum to appear); new Java files were LF, neighbours CRLF; plan text still described `useWorkPackForm(today)` and a committed `schema.d.ts`.
- Low, recorded not changed: singular path against docs/04's plural rule (`/me` precedent); no format check on a 200 body; cached date shows briefly on remount until the refetch lands; no timer across midnight; the `new-task-screen` skill still names `todayInRiyadh()` (a `.claude/` file, for Ahsan).
- Not verified by the reviewer: backend test, CI, the browser look at the date picker.

### BPA-48 at 15295e3, 13 Nov 2026 (qa-reviewer)
- Code and docs: 0 Critical, 4 Important, about 10 Minor. The reviewer could read Jira (the description with the comments embedded) and the diff; it did not run tests, Flyway or the lint, so those are the author's runs: red first for the V2, seed and persona checks (5 of 22 failing for the expected reason: no V2 yet; the 15 decision tests and `ModelDeployTest` passed at once, because the DMN and BPMN files predate the plan); green after the build; `npm run lint:bpmn` 0 warnings; full `./mvnw -B verify` 351 tests, 0 failures, after the review fixes.
- Checks passed: V1 byte-identical to main; V2 matches the delta table by table (20 tables, columns, types, NULLs, CHECKs, UNIQUEs, FKs, the rev. 2 fixes); the three parked items are absent; `override_remark`, `progress_retraction.approved_pct`, `cbs_manhour_snapshot` and A-2301 are in; the 15 decision tests map one to one to the 15 DMN rule IDs and assert the matched rule; seed statements are idempotent; eleven personas in the file, the sync, docs/04, ADR 0005 and the test.
- Important, fixed: (1) no test for the partial unique index, `UNIQUE (employee_id)` or `hours >= 0`: added; (2) the persona sync re-added a project the PPC Team had removed on every restart: now it seeds a user only while the user has no `user_project` row, with a test, and ADR 0005 says so; (3) the "V2 on a DB with Epic 1 data" proof did not run the seed twice: a test runs the seed again on a migrated database; (4) docs/09 still said seven personas and no project scope, `docs/data-model.md` kept stale markers ("seven groups", "Ahsan to confirm", "open points", missing 13.6 and 13.7, no `D365 F&O Finance` label): amended in place and corrected.
- Important, **open (a decision, not a fix):** the partial unique index on `digital_timesheet_line` departs from the plain UNIQUE that Ahsan approved on 11 Nov (comment 10530). It follows the epic spec A5 (Khitaba, 10 Nov) so that E2-06 can re-book a Worker, date and phase after a rejection. It was taken on Ahsan's "as recommended" and is not confirmed by Khitaba or Faraz. It can still be changed later, but only by a V3 once the QA server has run V2. Ahsan, Khitaba and Faraz confirm before merge.
- Minor, fixed: `E1021`, the main Epic 1 Worker, was put on leave in the seed (now E1203); a redundant column comment; constraint-message assertions now name the constraint; test comments that said "seven personas".
- Minor, recorded not changed: no 0 to 100 CHECK on `progress_retraction.approved_pct` (the delta states none); the `bpa.*` setting keys differ from the Jira text and nothing validates their values (plan Q9); the A-2301 to CBS-139-PIP-01 mapping and every Worker HR, leave and A-2301 value are invented synthetic ASSUMPTIONS (plan Q10); CBS-139-PIP-99 maps to no activity (BPA-69); `E2_00_*` test names against the `BPA<n>_` convention (Jira names kept); spec.md still cites `user-task-form` (left to Khitaba); the plan is the second commit, after the staged inputs (recorded in the plan).
- Not verified by the reviewer: test, build and lint runs; the Camunda permissions of the four new groups (none are added: no story starts the new processes yet); BPMN content beyond deploy; how the weekly timer behaves on the QA server (plan R4).

### BPA-49 at f2b246b, 17 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 8 other findings. Reviewer read BPA-49 in Jira (evidence), the plan, spec.md and the diff; no test was run by the reviewer
  (author: 6 BPA49 red first for the expected reasons, then 6/6 green, the five Epic 1 classes and PersonaSyncTest 100 tests, `./mvnw -B verify` 357 tests, 0 failures).
- Important (3):
  - Branch `bpa-49` (HEAD in lower case) has no description, against docs/04: fixed, renamed `BPA-49-start-timesheet-process` before the first push; plan header and Q9 updated.
  - Plan "Story last updated" behind Jira: re-read; the only change since is the assignee set to Ahsan (13:51); stamp updated. The guard choice (database row, not a Camunda
    search) stays an ASSUMPTION with no Jira comment yet: drafted in the PR for the developer's yes.
  - Publish-then-record can leave a row without a process when the model or the permission is missing (the publication call does not say whether a start event received
    it): accepted for the POC and written into the plan Risks and the endpoint's description ("already running" means "published once"); test 1 catches both causes. No re-publish route built.
- Other: fixed: `claim` result now checked (two simultaneous one-off calls: one 201, one 409). Documented: a Camunda 4xx on publish is an `IllegalStateException` (worker incident, endpoint 500).
  Left: no tests for 400, 503, 401, GET/HEAD on the path; test 2 uses two fixed pauses for its negative check; the instance finder reads at most 1000 variables; the 201 body reuses the schema name `TimesheetProcessRequest`.
- Test edit (said here and in the PR, L15): `TimesheetProcessStartApiTest` finder counts only ACTIVE instances; no assertion weakened (reviewer checked).
- Not verified by the reviewer: red-first runs, test runs, `lint:bpmn` (author: 0 warnings), the local stack (author, below), CI.
- Local stack (author, 17 Nov): WP-000030 taken through Epic 1 by API as the personas; Epic 1 instance COMPLETED at EndEvent_WorkPackAssigned, one `Process_PPC_TimesheetToProgress`
  instance ACTIVE at UserTask_BookHours for group supervisor, `published_message` row `WorkPackAssigned`; one-off call for it 409; WP-000011 (assigned before BPA-49) 201 then 409; an AwaitingFile Work Pack 409 "not assigned yet";
  unknown 404; deployed Process_PPC_WorkPackAssignment XML equals the repo file.

### BPA-50 at c850bf4, 17 Nov 2026 (qa-reviewer)
- Code: 0 High, 6 Important, 9 Nits. Reviewer read BPA-50 in Jira (Description, 19 scenarios, SOR Notes, 4 comments), the plan, the diff and REVIEW.md; no test was run by the reviewer
  (author: 21 backend tests red first with 404 "No static resource", then green on the first run; full `./mvnw -B verify` 384 tests; frontend 10 React tests red first
  with `Failed to resolve import "./BookHours"`; lint, format, build clean).
- Checks passed: all 19 scenario messages character-exact; check order; business date from the injected Clock and zone; week ends on the Thursday on or after the date; duplicate rule
  matches the partial index; decision inputs and `cbsClosed`/`workerOnLeave` sent as false; audit rows in the write transaction; security patterns cover every method; task serving.
- Important (6):
  - Production-team access (C-E2-5) is met only on paper: the list and the task stay supervisor-only because widening them would break `BPA15_otherRolesCannotReadTimesheets` and
    `BPA49_assignedWorkPackStartsTimesheetProcess`. This is an exception to the plan's own Q7 recommendation, taken so no merged test is edited silently: Ahsan or Faraz must accept it in
    the PR or settle Q7 with Khitaba. Fixed: openapi says so on the POST; the plan's Design, Files and Proof rows now match the diff.
  - PUT replaces hours, remarks and completion (a body with only `hours` clears the other two): fixed by stating it in openapi, the data model and the plan, and by a test
    (`aChangeReplacesTheRemarkAndTheCompletionItDoesNotCarry`).
  - Test gaps: added tests for 403 on GET, PUT and DELETE; a Draft line in a cut-off week (PUT and DELETE 400) and a Returned one corrected; the `HoursLoadedNotRemoved` flag; insert and
    delete audit rows; the four 404 texts; a body without a phase; and a React test for `canComplete=false` (Enter completes nothing). Not covered: the 503 path and the unique-index race.
  - Plan did not match the diff: Files table, Design and Proof rows corrected; "no existing test was edited" now says `PersonaSyncTest` gained one expected-permission line.
  - Transaction scope overstated: only the write, its audit rows and the status move are transactional; checks and the decision's sums run before it, so two simultaneous saves can both
    pass the daily and phase limits (only the one-line rule has a backstop). Fixed in the Javadoc, the data model and the plan; accepted for the POC.
  - Open for people: plan Q3 (scenario 2 title and Source Reference still say ASSUMPTION), Q5 (the screen was built inside BPA-50, so the story is larger than its 5 points), Q7, Q8 (who owns
    "Send to Timekeeper", so the Book hours task cannot complete yet), the Q9 ASSUMPTION comments (drafted for a yes), and the epic's intent/spec acceptance (Jira DoR box).
- Nits (9): fixed: DELETE documents its 400. Left: the API lets a Returned line be deleted while the screen offers Delete on Draft only (Jira comment 10515 names Draft); PUT and DELETE are not
  refused on a Cancelled time sheet; `add` does not check the Work Pack is Released or In Progress (FRD-7 §7.7.1; the plan chose not to); non-numeric hours show "Hours must be greater than 0";
  the remark length counts UTF-16 characters; the empty cell shows "+"; `<p role="group">` for the confirmation; two naming nits.
- Not verified by the reviewer: red-first runs (tests and code are in separate commits only for the plan), test runs, CI, a browser click-through (human gap), spec.md and data-model §13.1 in full.
- Local stack (author, 17 Nov): the supervisor's list shows the Book hours tasks; on WP-000031 a line booked (201), the Work Pack went Released to In Progress with one audit row, a change, a duplicate,
  a missing phase, a future date, 7.125 h, the timekeeper (403) and a production-team line all behaved as the tests say; the lines were deleted again.

### BPA-51 at 34fce81, 17 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 6 Nits. Reviewer read BPA-51 in Jira, the plan, spec.md and the diff; no test was run by the reviewer (author: `HoursBudgetApiTest` first run 8 of 9 green at once, since BPA-50
  already does the save-time rules, and `BPA51_sendRechecksTheBudget` red; then green; full `./mvnw -B verify` 402 tests; `lint:bpmn` clean; local stack: a blocked send returned the task with the message).
- Checks passed: DMN order and hit policy unchanged, only the daily input and rule entry changed, every caller passes `dailyHoursLimit`; BPMN touched in the three planned places only; the worker is read-only
  (idempotent) with a clean error path; save and send use the same message builders; `TaskService` adds the messages for `UserTask_BookHours` only and exposes no new variable; the 8 DoD test names are present.
- Important (3), fixed: `cbsCodeRef` missing from `lineChecks` although the plan and the BPMN text list it; the BPMN documentation of `ServiceTask_PrepareHoursSubmission` stale; no test for `BoundaryEvent_NothingToSubmit`
  clearing `lineCheckResults` (added `aLaterSendWithNothingToSendDoesNotShowTheEarlierBudgetMessages`).
- Nits (6): left: unclear failure for a missing `workpackId`; `app.daily-hours-limit` not validated (zero or negative accepted); no test overrides the setting through the save path and the daily text at send is not
  asserted; plan counts (fixed); a stale comment in `BookHoursApiTest`; a Blocked entry with no message (CBS closed, leave) shows nothing on the returned task until BPA-69 and BPA-75 add their texts (written into the plan).
- Found while building (not by the reviewer): the business rule task had no input mappings, so the original model could never block a line; six `zeebe:input` mappings fixed it (plan, Progress and departures).
- Edit to an existing test (said in the PR): `Epic2DecisionTablesProcessTest.hours(...)` passes `dailyHoursLimit` 16; `ProcessTestApplication` excludes the new worker.
- Not verified by the reviewer: red-first runs (tests and code are one commit), test runs, `lint:bpmn`, deployed models against the repo files, CI, Operate.

### BPA-52 at b4e53bb, 18 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 5 Nits. Reviewer read BPA-52 in Jira, the plan, the diff and REVIEW.md; no test was run by the reviewer (author: `TimesheetFileApiTest` first run, before any production code, 19 of 20 red with
  404 "No static resource api/v1/timesheet-files" and one error on the oversize upload; React red on the missing import; then green; full `./mvnw -B verify` 427 tests; frontend 75 tests; local stack: the demo file
  uploaded as supervisor, 3 rows Saved, again: duplicates, result as CSV, template, timekeeper 403).
- Checks passed: row order and texts against the Gherkin and data model 13.2.3; no BPA-50 or BPA-51 rule copied (every row goes through `HourLineService.add`); the form's behaviour unchanged (entry source Form, no extra audit row);
  in-approval detection matches the `hours_submission` stage CHECK; SQL parameterised; security rule covers every method; frontend follows frontend/CLAUDE.md; all 17 DoD test names, tests never use the demo files.
- Important (3), fixed: an `Hours` text like `1E999999999` made `BigDecimal.add` build a billion-digit number in the budget sums (a stall from one authenticated row; the JSON form had the same weakness): refused in `HourLineChecks.hours` for both;
  the result CSV did not neutralise cells that start with =, +, - or @ (CSV injection): apostrophe prefix, with a test; the added `BookHours.test.tsx` test was not in the plan: added to it.
- Nits (5), left in the plan: an engine failure mid-file leaves the failing row and the file outcome unlogged; the global 20 MB swallow size and the portal's 8 MB nginx limit; the 5000-row cap counts non-blank rows; exact matching of Phase and Badge No and
  the reused `assignment-file` CSS classes; CSV row numbers count records (a quoted line break is one). BPA-12's CSV converter has the same formula gap: proposed as its own item.
- Not verified by the reviewer: red-first runs (tests and code are one commit), test runs, CI, the local stack, a browser.

### BPA-53 at 4495f58, 18 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Important, 8 Nits. Reviewer read BPA-53 in Jira, the plan, spec.md, the diff and REVIEW.md; no test was run by the reviewer (author: `HoursValidationApiTest` first run before any production code, 9 of 10 red, all on the missing
  `UserTask_ValidateHours` task, `BPA53_nothingToSendStaysWithSupervisor` green at once as planned; then green; full `./mvnw -B verify` 446 tests, 0 failures; frontend 88 tests, lint, Prettier, tsc, build; Redocly lint; local stack: send, amend,
  return, correct, resend, validate on WP-000011, Operate at `UserTask_ApproveHoursProduction`).
- Checks passed: security rules cover every method and do not widen the Supervisor's rule; allow-list and `TaskSummary` enum; idempotency keys (round and task key); the Timekeeper cannot reject; one in-approval rule and text for form and upload;
  no schema change; the 10 DoD test names match Jira; no real personal data.
- Important (4): (1) plan header older than Jira `updated`: story text re-read, unchanged (only the status moved): header bumped; (2) scenario 6 deletes and re-adds instead of changing the line's phase (plan Q6): left, open for Faraz or Khitaba,
  to state in the PR; (3) delete of an upload-created line answered 500: fixed here with a test; (4) the epic's intent.md and spec.md are not accepted (Jira DoR box): left for the Product Owner, to state in the PR.
- Nits (8): fixed: stale `hoursDecision` and `hoursReason` after a send (cleared in `submit-hours`); the plan's Files table. Left: the amend state check is outside the write transaction; an amend with unchanged hours writes only the reason row;
  `find` builds its header as an `Object[]`; three comment and line-length points.
- Edits to existing tests (said in the PR): `BPA50_theTaskIsNotCompletedFromThisScreen` replaced by four BPA53 tests of Book hours; `ProcessTestApplication` excludes the two workers; `BookHoursFixture.reset()` clears `hours_decision`.
- Not verified by the reviewer: red-first runs, test runs, CI, the compose stack, a browser click-through (human gap), Jira comments.
- After the review fixes the author re-ran `HoursValidationApiTest`, `BookHoursApiTest` and `TimesheetFileApiTest` (14, 28 and 21 tests, 0 failures); the full verify was not run again.

### BPA-56 at 73e5914, 18 Nov 2026 (qa-reviewer)
- Code: 0 High, 5 Important, 5 Nits. Reviewer read BPA-56 in Jira (evidence, changelog, comment 10547), the plan, spec.md, REVIEW.md, data model §13.2 and the full diff; ran `npx vitest run src/features/timesheets` (39 tests, all passed);
  no backend test was run by the reviewer (author: `HoursProductionApprovalApiTest` red first, 10 of 11 failed, scenarios on 404 "Task not found" or the refused step; then green 11/11; full `./mvnw -B verify` 459 tests, 0 failures;
  frontend 97 tests, lint, Prettier, tsc, build; Redocly lint; local stack: send, validate, reject, re-book, send, validate, approve, instance at `UserTask_ApproveHoursPpc`).
- Checks passed: the 6 DoD test names; decision table per step against E2-D2; the decision row is inserted first, so a retry returns before the stage guard; `WrongStage` rolls the decision back; `decideAsTimekeeper` keeps BPA-53's audit values;
  amend stays timekeeper-only and `hours-submissions/**` covers every method; the segregation check runs after group, state, allow-list and validity and before assign; no BPMN, DMN or migration change; the read allow-list leaves `hoursDecision` out;
  the `SubmissionLines` extraction leaves the ValidateHours DOM and tests unchanged; Jira drift is status and assignee only.
- Important (5): fixed: `TaskConfig.java` added to the plan's Files table; scenario 1 now asserts the Ppc task's candidate groups are exactly `ppc-team`; the contract documents the segregation 403 and the BPA-53 and BPA-56 decision 400 texts (x-assumption).
  Recorded, history left as is (to state in the PR): two commits titled "plan unaffected" carried departures that the plan recorded one commit later; the React red run happened but tests and code share commit 90deb5b, and the `TaskValidityTest` row
  went in with `TaskValidity`. Open: the Jira comment for the ASSUMPTIONs (plan Q1, Q2, Q4, Q6), to be shown to Ahsan first.
- Nits (5): fixed: scenario 6 asserts the candidate-group text; the wrong-stage test matches the `WrongStage` message; `lineStatuses` is scoped to the instance; the plan header bumped (no content change). Left: a malformed `hoursSubmissionId` in
  `HoursSegregationCheck` would answer 500 (engine-set variable); no test for the worker's unknown-decision and missing-reason fail paths or the TaskList "Decision recorded" branch; React tests named `BPA56_` that are not Jira scenarios.
- Edits to existing tests (said in the PR): `TaskValidityTest` gained a row; `BookHours.test.tsx` gained `BPA56_rejectedHoursShowTheReason`; none changed.
- After the review fixes the author re-ran `HoursProductionApprovalApiTest` (11, 0 failures) and the Redocly lint; the full verify (459) ran before them.
- Not verified by the reviewer: backend test runs, the red-first output, CI, the local stack and a browser (Ahsan checked the screens in the portal, 18 Nov), the Jira dev-panel PR identity.

### BPA-57 at 65c27f6, 18 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Important (process), 5 Nits. Reviewer read BPA-57 in Jira (evidence view), the plan, REVIEW.md and the full diff; ran no tests (author: `HoursPpcApprovalApiTest` red first, 15 of 15 failed before any production code, on 404 "Task not found"
  because `UserTask_ApproveHoursPpc` was not on the allow-list, scenario 2 only on its Given; then green 15/15; full `./mvnw -B verify` 475 tests, 0 failures; frontend 101 tests, lint, Prettier, tsc, build; Redocly lint not re-run (contract edit
  limited to an enum value, a description and a 409 example); local stack: send, validate, production approve, PPC approve, round 1 Closed/Approved with 4 lines Approved, change, delete and amend of an Approved line 409, a new line and round 2).
- Checks passed: Ppc Approved sets the lines Approved and closes the submission as Approved; Returned and Rejected unchanged; the retry-safety correction (`earlierDeciders(submissionId, "Ppc")` leaves out the step's own decisions); the sender check runs before the
  earlier-decider check in the task API and the worker, with status and text as plan option A (403 BPA-56's text; 409 the Jira text); read access, allow-list and candidate group; no secrets or real personal data; the 7 DoD test names; red-first commits
  (d9db07c tests and contract only; e3194a2 React tests) precede the production commits.
- Important (2): the Jira comment for the ASSUMPTIONs (plan Q1, Q2, Q6) is not posted: left, to be shown to Ahsan first; the plan header was older than Jira's `updated` (status move only): header and Readiness row updated.
- Nits (5): fixed: the blank line in `TaskValidityTest`; REVIEW.md entry; the plan's final status. Noted: the read endpoint has no project scope for ppc-team (as the other two groups; BPA-76 to BPA-79); the commits titled "plan unaffected" carried the
  `earlierDeciders(step)` correction and the changed unknown-step message (recorded in the plan in 65c27f6).
- Edits to existing tests (said in the PR): none; `TaskValidityTest` gained a row. `ApproveHoursProduction.tsx` moved to a shared `ApproveHours` with a title prop; its tests are unchanged.
- Not verified by the reviewer: test runs, lint, build, the local stack, CI, the Jira dev-panel PR identity.
- After the review fixes only a blank line and documents changed; the full verify (475) was run before them.

### BPA-58 at 77fff3c, 19 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Important, 6 Nits. Reviewer read BPA-58 in Jira (evidence view), the plan, spec.md, REVIEW.md and the full diff (10 commits, 37 files); ran no test, no BPMN-vs-deployed diff, no CI, no browser (author: `FmsHoursExportApiTest` red first, 18 of 18 failed (17 timed out waiting for `UserTask_SendHoursToFms`, the unknown-file test got "No static resource"); `TaskValidityTest` row red; React `SendHoursToFms.test.tsx` red on the missing import; then green 18/18 and, after the re-run tests, the class again inside the full `./mvnw -B verify` (487 tests: 485 passed, 2 `ProcessTestApplication` context errors, fixed, both pass); `FmsHoursFileWriterTest` 5, `PersonaSyncTest` 4; frontend 106 tests, lint, Prettier, tsc, build; Redocly lint and bpmnlint; local stack: cut-off by hand, 4 rows, download, 403 for supervisor, 400 "Reason is required", Sent to FMS 204, instance at `UserTask_UploadCompletionReport`).
- Checks passed: the 13 `BPA58_` test names and order against the Jira Definition of Done, one per scenario, scenario 9's Given asserted first; red commits 043c269 and eb07bd8 precede the implementation; `generate()` returns the period's files first, selects `FOR UPDATE` and stamps in one transaction; rejection releases only that file's lines, audited, and keeps the file; allow-list, `TaskValidity`, `FmsHandOffCheck` all before assign and complete; download is ppc-team only and returns the stored bytes; the BPMN diff, ignoring coordinates, is the new service task, two flows, two documentation texts and a lane reference.
- Important (4): fixed: `templates/README.md` named `FmsHoursTemplateTest` (folded into `FmsHoursFileWriterTest`); the plan's Files table now lists `TaskService`, `TaskConfig`, `FmsHoursExportService`, `FmsHandOffCheck`, `PersonaSync`, `PersonaSyncTest` and `ProcessTestApplication`; the plan records the deploy step for stale weekly instances (cancel them before the new `bpa-app` starts; the first stale job would open the current week; old version 3 instances record nothing at the Send task; `PersonaSync` needs a restart). Recorded, to state in the PR: the three re-run tests and the writer test came after the implementation (no red run) and no test proves the one-transaction claim; open Jira items (the ASSUMPTION comment Q8 to Q13, Q12, the epic's intent.md and spec.md acceptance); the QA server's stale-instance count is still open.
- Nits (6): fixed: "Outcome must be Sent to FMS or Rejected by FMS" and "File is not part of this task" marked ASSUMPTION in `api/openapi.yaml` and in plan Q11; the three new imports in `ProcessTestApplication`. Left (POC): a file with an outcome is skipped silently on a re-run even for a different outcome; duplicate `fmsHandOffs` entries are not refused; a rare concurrent headers-only run ends in a unique violation and the job retry; the download has no project scope for ppc-team (BPA-76 to BPA-79); five React tests named `BPA58_` are not Jira scenarios; a job delayed more than a week opens the wrong week (Q8).
- Edits to existing tests (said in the PR): `PersonaSyncTest.expectedServicePermissions` gained `Process_PPC_WeeklyProgressPeriod`; `bpatest/ProcessTestApplication` excludes the three new workers; `BookHoursFixture` gained `fmsBackground` and `fmsLines` and clears `fms_hours_export`; `TaskValidityTest` gained a row; none changed to make it pass.
- Not verified by the reviewer: backend and frontend test runs, the BPMN against the deployed definition, CI, the local stack, a browser, the Jira dev-panel PR identity.
- After the review fixes only a README line, two sentences in the contract, import order in a test-support class and documents changed (README, plan, REVIEW.md); the full verify (487) ran before them; after them the Redocly lint passed, `Epic2DecisionTablesProcessTest` and `SkeletonWorkerProcessTest` (17) passed again, and the deployed definition (version 4) matches `models/bpmn/Process_PPC_WeeklyProgressPeriod.bpmn` byte for byte after whitespace normalisation.

### BPA-59 at 8c4da85, 19 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Important, 6 Nits. Reviewer read BPA-59 in Jira (evidence view, 3 comments), the plan, spec.md and the full diff, and compared BPA-52's reader before and after the extraction; ran no test (author: `CompletionReportApiTest` red first, 20 of 20 failed (404 "No static resource" on the upload, or on the Given of the scenarios that need a report; the supervisor 403 got 404); `TaskValidityTest` row red; React `UploadCompletionReport.test.tsx` red on the missing import; green 20/20 on the first implementation run, 24 after the review; BPA-52's `TimesheetFileReaderTest` (4) and `TimesheetFileApiTest` (21) unchanged and green against the extracted reader; full `./mvnw -B verify` 533 tests with 2 failures in existing tests (`ModelResourcesTest` forbids an .xlsx under backend/, `FlywayBaselineTest` pins the migration list), fixed and re-run green; frontend 112 tests, lint, Prettier, tsc, build; Redocly lint; local stack: an unusable report returned the task with "No usable rows in the completion report", a mixed report showed each outcome, completing it set `reported_pct` 40.00 and 120.00 and the instance reached `UserTask_ApproveCompletion`; supervisor 403).
- Checks passed: the 12 `BPA59_` names against the Jira Definition of Done, one per scenario; the red commits 7f11d9a and 4bf23f9 precede the implementation; the extraction is behaviour-preserving (extension dispatch, csv and xlsx paths, header matching, blank-row rule, `MAX_ROWS`, the POI cap); Jira's row texts exactly; V1 and V2 untouched, V3 consistent with the data model; the re-run key is the report's own outcome; `CompletionReportCheck`, the allow-list, `UploadTaskResolver` and the ppc-team rule on both paths and every method.
- Important (4): fixed: a numeric cell is read as its own value (`rawNumbers`, completion report only; the display rounded 40.125 under a `0.00` format); `GET .../result` keeps the contract's meaning of `outcome` (the decision Accepted or Invalid is hidden, a file-level line is not overwritten); a row with a missing value counts for the duplicate rule; each fix has a test written red first. Recorded, to state in the PR: tests written after the implementation with no red run (`CompletionRowChecksTest` first 9, `aRerunOfReadCompletionReportChangesNothing`), nothing tests the one-transaction claim with a rollback; the Jira comment for the ASSUMPTIONs (plan Q9 to Q11) and the departure from comment 10490 are for Ahsan to see first.
- Nits (6): fixed: the Source in the message is trimmed; the worker's "does not belong" branch has a test; the plan header carries Jira's `updated`. Left (POC): the period's CutOff status is not checked at upload; a NUL character in a .csv value gives 500; `setReported` overwrites a row that has `approved_pct` (unreachable before BPA-60); a deleted Work Pack between upload and completion makes the job retry; a missing `taskKey` gets the framework's 400; no `TabularFileReaderTest` of its own.
- Edits to existing tests and test support (said in the PR): `TestBrowser.postMultipart` added; `BookHoursFixture` clears three more tables and gained `completionBackground`; `bpatest/ProcessTestApplication` excludes `ReadCompletionReportWorker`; `FlywayBaselineTest`'s expected migration list gained V3; `TaskValidityTest` gained a row; none changed to make it pass.
- Not verified by the reviewer: backend and frontend test runs, CI, the local stack, a browser, the Jira dev-panel PR identity.
- After the review fixes the author re-ran `CompletionRowChecksTest` (11), `CompletionReportApiTest` (24), `TimesheetFileReaderTest` (4) and `TimesheetFileApiTest` (21), all green; the full verify (533) ran before them and the new reader option was not run through the rest of the suite.

### BPA-60 at e0e161e, 20 Nov 2026 (qa-reviewer)
- Code: 0 High, 5 Important, 5 Nits (and 3 uncounted). Reviewer read BPA-60 in Jira (evidence view, 3 comments), the plan, the full backend, BPMN, contract and frontend diffs; ran no test, lint, build or Docker (author: `CompletionApprovalApiTest` red first, 19 of 19 failed with 404 "No static resource api/v1/progress-periods/…" (the completion scenarios at the GET that builds their payload, one step before the plan's "Task not found"); `TaskValidityTest` row red; React `ApproveCompletion.test.tsx` red on the missing import; green after the implementation 17 of 19 (two tests read the database before the record step had run, fixed in the tests), then 20; full `./mvnw -B verify` 559 tests with 1 failure, `ConfirmWorkPackApiTest.BPA23_correctMaterialsAndPhases`, which nothing in the branch touches and which passed when its class was re-run alone (9 of 9); frontend 117 tests, lint, Prettier, tsc, build; Redocly lint and bpmnlint; local stack on process definition version 6: reset, cut-off, Send hours to FMS, report upload, the read model, each refusal (400 coverage, decimals, remark, remark for a no-report-row Work Pack, 0 to 100; 409 week before not locked; 403 cost-controller), the approval (4 rows, WP-000011 changed to 38 with its remark) and the instance at `ServiceTask_PrepareProgressCheck`).
- Checks passed: the 12 `BPA60_` names against the Jira Definition of Done, one per scenario; red commits 366d19d and 2bcfb6b precede the implementation f7e67cb and 4b9053c; read-model SQL has no double-counting (unique `workpack_progress` per Work Pack and week, scalar subqueries) and no null path throws; the check order (409, coverage, decimals (38.1250 refused, 38.10 accepted), range, remark, remark length) with every refusal before assign and complete; worker: `override_remark` NULL when unchanged, `previous_pct` the last locked %, audit per column once; BPMN flows back into `Gateway_MergeApproval` untouched; wiring (TaskValidity, allow-list, SecurityConfig, `TaskSummary`); no secrets, no migration.
- Important (5): fixed: the Hours test now discriminates (reported % 35, hours-based 40.00; it passed at once, so the basis is used); a Locked week is refused by `record` (a stale instance cannot overwrite it); the BPMN documentation and the plan no longer say "completedTaskKey" (the re-run key is the values); the plan header carries Jira's `updated` (11:03:43, description unchanged); the plan's Files table and departures list `BookHoursFixture` as not needed. Recorded, to say in the PR and the Jira comment: under the Hours basis an untouched pre-fill that differs from the reported % needs a remark (Jira rule (a) read literally; pinned by a test; question for Jira), and an hours-based % above 100 is pre-filled then refused; Jira's description lists a retraction reason field that plan Q3 leaves out (BPA-61 and BPA-63 own retractions); the screen caches the week's rows (a Work Pack that becomes In Progress while the task is open fails coverage until the task is reopened); the ASSUMPTION comment for Jira is not posted yet.
- Nits (5 and 3): fixed: a week that cannot be loaded is shown as such and blocks completion; the approved % is a plain decimal on the screen and in `parse` (an exponent or hexadecimal is not a number); each with a test written red first. Left (POC): `basis()` falls back to Physical for any other value; `approve` keeps `approved_at` and `approved_by` when the same values are approved again after a return; the negative scenarios never failed on their own rule in the red run; React test names carry the `BPA60_` prefix but are not Jira scenarios.
- Edits to existing tests and test support (said in the PR): `bpatest/ProcessTestApplication` excludes `RecordCompletionApprovalWorker`; `TaskValidityTest` gained a row; none changed to make it pass. Tests written after the code with no red run: `aRerunOfRecordCompletionApprovalChangesNothing`, `underTheHoursBasis…NeedsARemark` (pins an ASSUMPTION), `CompletionApprovalServiceTest` (3, the "1e1" one red first).
- Not verified by the reviewer: any test, lint or build run, `models/` against a deployed definition, spec.md and the data-model delta, a browser, the Jira dev-panel PR identity.
- After the review fixes the author re-ran `CompletionApprovalApiTest` (22), `CompletionApprovalServiceTest` (3), `TaskValidityTest` (10), `ModelDeployTest` (2), `ModelResourcesTest` (2) and the React `src/features/progress` tests (15), all green; the full verify (559) ran before them.

### BPA-61 at fc714b7, 20 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 4 Nits. Reviewer read BPA-61 in Jira, the plan, the epic spec and the backend, BPMN and test diffs; ran no test or Docker (author: `ProgressRuleApiTest` red first, 10 of 10 failed at f9bf94b; full `./mvnw -B verify` 579 tests green before the review fixes).
- Checks passed: the 9 `BPA61_` names against the Jira Definition of Done, one per scenario; the red commit precedes the model and implementation commits; the BPMN rewiring (inputs reach the decision, the Work Pack is kept in each result, the record task sits before `Gateway_ProgressOutcome`, diagram edges consistent); `setRuleResult` locks the row, skips an unchanged value and audits each change; the messages equal Jira's three texts.
- Important (3): fixed: the three extra tests the plan listed were missing and are added (`aRerunOfPrepareProgressCheckGivesTheSameChecks`, `aRerunOfRecordProgressResultChangesNothing`, `theMessagesAreResetOnTheNextPass`; they test existing code, so no red run); scenario 8 now asserts exactly one retraction task and the old Approved row kept; the plan's "Files that change" matches the diff and the fail-with-no-retries choice is recorded as a departure. Left: the Jira ASSUMPTION comments (Q2, Q7, Q8) wait for Ahsan's yes; the scenario texts "with retraction reason" are not stored until BPA-63 (Q2, approved).
- Nits (4): left (POC): a malformed `progressPeriodId` reads as "no period"; `parse` accepts any number text; BPMN `retries` 3 beside a worker that fails with 0 retries on bad input; the `ruleResult` test helper returns null for a missing row.
- Edits to existing tests and test support (say in the PR): `CompletionApprovalApiTest.awaitRecorded` accepts any step after the record step (the weaker wait is accepted; no stored-value assertion changed); `bpatest/ProcessTestApplication` excludes the two new workers; `BookHoursFixture` resets `progress_retraction`. `ProgressRuleApiTest.ruleResult` was changed after the red run. Tests written after the code with no red run: `ProgressMessagesTest` and the three extras.
- Not verified by the reviewer: any test or Docker run, `models/` against a deployed definition (the author compared the deployed BPMN and DMN with the repo, equal), a browser.

### BPA-62 at d10a8ac, 20 Nov 2026 (qa-reviewer)
- Code: 0 High, 0 Important, 5 Nits. Reviewer read BPA-62 in Jira, the plan and the backend, contract and test diffs; ran no test or Docker (author: `EarnedManhoursApiTest` red first at 9fd70da, 13 of 14 failed; 14/14 green at 81f73e4; full `./mvnw -B verify` 601 tests green).
- Checks passed: the 8 `BPA62_` names against the Jira Definition of Done, one per scenario; Earned worked out in one division from the unrounded % (scenario 7 gives 400.00, not 399.96); Draft excluded; the % is this week's approved %, else the latest Locked week's, else 0; the Locked-week guard, the stale-row delete, audit rows and re-run safety; the security rule order (ppc-team and cost-controller on the new path, project-manager refused, cost-controller still refused on `/workpacks`); the contract follows docs/04; `EarnedManhoursApiTest` was not edited after the red run.
- Nits (5): left (POC): the Locked check is not atomic with the writes (BPA-66 and BPA-67 should lock the period row); the last-locked base for `lastLockedEarnedManhours` is the activity's latest Locked row (recorded in the plan, Q7); `BPA62_lockedWeekIsNotRecalculated` alone cannot fail on its 12 Nov assertion (`aLockedWeekIsRefused` guards it). Fixed: the delta file is in the plan's file table; the PR text will list the disclosures.
- Edits to existing tests and test support (say in the PR): `ProgressRuleApiTest.BPA61_allAcceptedGoesToEarnedManhours` accepts `ServiceTask_PrepareVarianceCheck`; `CompletionApprovalApiTest.AFTER_RECORD` and both classes' `cancelWaiting` lists gain the new step; `BookHoursFixture` clears `activity_progress`; `bpatest/ProcessTestApplication` excludes `CalculateEarnedManhoursWorker`; none changed a stored-value assertion. Tests written after the code with no red run: `EarnedManhoursServiceTest`. The 501 stub in the contract commit is replaced by the implementation.
- Not verified by the reviewer: any test or Docker run, `models/` against a deployed definition (this story does not change `models/`), a browser.

### BPA-63 at 5713987, 21 Nov 2026 (qa-reviewer)
- Code: 0 High, 5 Important, 5 Nits. Reviewer read BPA-63 in Jira, the plan and the backend, contract, frontend and test diffs; ran no test or Docker (author: `RetractionApiTest` 13 of 13 red at 300c7b1, React 2 red plus the missing screen at 12f6dec; green after; full `./mvnw -B verify` 617 tests with one failure, `FlywayBaselineTest` not listing V4, fixed and rerun green; local-stack proof of the approve and decline paths and the deployed BPMN equal to `models/`).
- Checks passed: the 8 `BPA63_` names against the Jira Definition of Done, one per scenario; the Jira texts exactly ("Reason is required", "A retraction reason is required when completion falls below last week (30%)", "You cannot approve a retraction you requested", "Retraction declined: <reason>"); the request written in the transaction of the approval (a refusal rolls it back); decided rows never touched; the re-run key `task_key` with the V4 `UNIQUE (task_key, workpack_progress_id)` and the dropped constraint name matching V2; segregation in the task API and again in the worker; `Flow_RetractionApproved` on `retractionOutcome`.
- Important, fixed or recorded: (1) `retractionApproved` was not in the plan and had no test: recorded in the plan (departure 1) and `theReadModelShowsTheRequestAndItsOutcome` added (after the code, no red run); (2) the screen's `needsReason` can ask where the server would not (a % changed to an earlier Approved % that is not the stored one): the comment now says "the same cases or more", and `BPA63_anApprovedRetractionNeedsNoNewReason` pins the stored-% case; (3) the ASSUMPTIONs are not yet in Jira: the comment text is shown to Ahsan and posted only on his yes; (4) plan files list differs from the diff: updated (`RetractionRules`, `ProgressRetractionRepository`, `FlywayBaselineTest`, `TaskConfig`); (5) test-first evidence: recorded in the plan's Progress section and the PR.
- Important, accepted (POC): no partial unique index on open requests, so two open requests for one Work Pack row are prevented only by the process (one Approve completion task at a time); a V4 index would be a new constraint on the same migration.
- Nits (5), left: the audit of `decided_at` and `task_key` (and `workpack_progress_id` on insert) is not written; Complete on the Project Manager's screen before the week has loaded sends an empty list and gets the server's 400 "Decisions are required"; an Approved decision with a reason supplied ignores the reason; `decide` checks the Locked week before the re-run key, so a retry after the lock fails instead of returning the stored outcome; `ofPeriod` is read once per row in `request()` and once per week in the read model (N+1 on a small table).
- Edits to existing tests (say in the PR): `ProgressRuleApiTest`'s `approve` helper sends `retractionReason` for a changed % (a decrease now needs one); `FlywayBaselineTest` lists V4. The plan's extra test `segregationAlsoFailsTheJob` is `segregationAlsoFailsTheRecordStep`.
- Not verified by the reviewer: any test, Docker or browser run; the red-first outputs; the deployed BPMN against `models/` (author: same hash after whitespace normalising); `docs/data-model.md` §6.1 in full.

### BPA-64 at 3496c77, 21 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 11 Nits. Reviewer read BPA-64 in Jira, the plan and the backend, contract, frontend and test diffs; ran no test or Docker (author: `VarianceApiTest` 19 of 19 red at 67cec28 and green after; `MonthSnapshotTest` 3 of 3; full `./mvnw -B verify` 640 tests, 0 failures; `npm test` 134 of 134; local-stack proof of the alert, both emails, both endpoints, the review and the deployed BPMN and DMN equal to `models/`).
- Checks passed: the 13 DoD test names, once each (11 in `VarianceApiTest`, 2 in `MonthSnapshotTest`); the alert text and "A remark is required for <CBS> (alert raised)" match Jira; the boundary is decided on the unrounded value (1150.00 WITHIN, 1150.01 OVER, shown "15.00"); V5 (nullable user, `recipient_email`, one-recipient CHECK, the generated UNIQUE dropped by lookup, unique index over `coalesce` matching the `ON CONFLICT` inference); in-system row first, email sent only when not recorded then recorded; PCON Manager email-only; the BPMN mappings, the new `ServiceTask_RecordCbsReview` (lane, shape, flows) and the DMN description; the month lock once only, snapshot never updated, no-CBS lines excluded; `cbs-actuals` and `me/variance-alerts` rules before `/progress-periods/**`; `cbs_review` upsert with audit.
- Important, fixed: (1) an over-forecast CBS with nobody to alert (the Cost Controller group answers no member, as when bpa-service lacks GROUP READ, and no PCON address) completed silently, so no alert row existed, the screen showed `alert=false` and the remark rule was not enforced: `VarianceAlertService` now throws and `SendVarianceAlertsWorker` fails the job with no retries and a message ("No recipient for the man-hour alert…"); `VarianceAlertServiceTest` red first (2 of 2), then green.
- Important, for the PR and Jira: (2) the Outline's "1150.01 alerts" row is the extra `aBoundaryJustAbove15PercentAlerts`, not a `BPA64_` name (the DoD lists 13 names; recorded in the plan, departure 3); (3) the ASSUMPTIONs and the new element are not yet commented in Jira (shown to Ahsan first, posted only on his yes).
- Nits, fixed: a Cost Controller with no `app_user` row no longer hits the foreign key (skipped with a warning, in the same unit test); the new `Flow_ToApproveWeek_di` edge overlapped `Flow_ToIsWeekApproved_di` and now enters the bottom of `UserTask_ApproveWeeklyProgress`; the React extras `theServersRefusalIsShown` and `theCostControllerSeesTheirAlerts` lost the `BPA64_` prefix.
- Nits, left (POC): `MonthLockJob` hardcodes `zone = "Asia/Riyadh"` in the annotation (the code uses the injected zone); `variance_pct numeric(7,2)` would overflow for a tiny forecast (for example 0.01 MH); the column comment of `recipient_email` is a setting, not a system (V5 has run on the local database, so it is left); the as-built paragraph sits under §13.5.1 (`cbs_review`) in the data model; an empty or missing `cbsReviews` list is refused with "Reviews are required" (a week with no CBS rows could never complete the review; not reachable with the seed data), and an alerted CBS whose entry is omitted is covered by the record step, not by a test; `ProgressRuleApiTest`, `EarnedManhoursApiTest` and `RetractionApiTest` waits are weaker (`VARIANCE || REVIEW`); `VarianceMath`, `SchedulingConfig` and `types/api.ts` were not in the plan's file list, and `MyVarianceAlerts` has no hook of its own (the query is in the component).
- Edits to existing tests (say in the PR): `PersonaSyncTest.expectedServicePermissions` pins the new GROUP READ on `cost-controller`; `FlywayBaselineTest` lists V5; `BookHoursFixture.reset` clears the four new tables; `EarnedManhoursApiTest`, `ProgressRuleApiTest`, `RetractionApiTest` and `CompletionApprovalApiTest` accept the review step and cancel the new variance elements. No stored-value assertion changed.
- Not verified by the reviewer: any test, Docker or browser run; the red-first outputs; Jira ASSUMPTION comments.

### BPA-65 at d414d61, 22 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Important, 9 Nits. Reviewer read BPA-65 in Jira, the plan, REVIEW.md and the backend, contract, frontend and test diffs; ran no test, Docker or Flyway (author: `CostVarianceApiTest` 10 of 10 and `DailyCloseCostCheckTest` 5 of 5 red at 0bded38 and green after; full `./mvnw -B verify` 662 tests, 0 failures; `npm test` 136, lint, format and build clean; local-stack proof of the weekly cost alert, both emails, the three persona views, the review and the deployed BPMN and DMN equal to `models/`).
- Checks passed: the 11 DoD test names, once each as Java tests (the React copy of `BPA65_costVarianceOnCostControllerReview` is intended); Jira's alert text and the check date (not the week ending); the 10% boundary on the unrounded value in the DMN and in `CostVarianceMath`; the V6 partial unique indexes against their `ON CONFLICT` clauses and the backfill; weekly then daily and daily then weekly on one day; recipients (project-manager, the PCON address, never cost-controller); the close window for lock day 1 and 16 and a year end, with the setting shared with `MonthLockJob`; the remark rule over linked Cost alerts; `/me/variance-alerts` open to every persona and only ever the session user's rows; `linkCostToPeriod`.
- Important, fixed: (1) one CBS that failed (the decision could not be evaluated, or its alert row could not be written, for example a `numeric(7,2)` overflow) stopped the whole daily run, so no later CBS was alerted and the job only fires at 06:00: `DailyCloseCostCheckService.runFor` now checks and alerts each CBS on its own, logs the failure, goes on, and fails once at the end naming the CBS; `DailyCloseCostCheckServiceTest` (2 tests, mocks) red first (2 of 2 at 9447205), then green.
- Important, fixed or recorded in the plan: (3) the plan header and readiness row were stale against Jira (re-read: the only change since the recorded time is the status In Progress → In Review by Ahsan on 22 Nov 00:36; the description and acceptance criteria are unchanged since 12 Nov); (4) the plan did not say that `MyVarianceAlerts` changes only its list key (the guard test passed before any change) and that `ProcessTestApplication` is untouched (its scan covers only the worker package).
- Important, for Ahsan and Jira: (2) the Jira BPMN Reference still names the proposed `Process_PPC_DailyCloseCostCheck` / `StartEvent_DailyCloseCheck` while the build is the scheduled `DailyCloseCostCheckJob`; a comment proposing the new reference text is shown to Ahsan first and posted only on his yes, and Faraz or Khitaba should accept that no model is added (the DoR box stays open until then).
- Nits, left (POC): a Camunda retry after a mail failure that crosses midnight Asia/Riyadh takes a new check date and sends a second alert for the same weekly run (at-least-once, as BPA-16); a man-hour "nobody to alert" failure ends the weekly send job before the cost alert is tried (both need no reachable Cost Controller and no PCON address; not reachable with the seed data); `VarianceAlertRepository.exists` ignores its `recipientIsEmail` argument (pre-existing) and `record()` names the Manhour index whatever its `type` (only Manhour calls it); `BookHoursFixture.reset` deletes every `cbs_actual_cost` row and reinserts the seed row, so a second seed row would be lost to every class that calls it; two long lines in `CbsActualsReadService`, a fully qualified `java.util.Set` in `CbsActualsRepository`, and the wording of one log line.
- Edits to existing tests (say in the PR): `PersonaSyncTest.expectedServicePermissions` pins `GROUP:project-manager` and `Decision_CostVariance`; `FlywayBaselineTest` lists V6; `VarianceApiTest.myVarianceAlertsShowsOnlyMine` (a supervisor now gets 200 with an empty list, was 403); `BookHoursFixture.reset` restores the seeded cost rows. No stored-value assertion changed. The name `BPA65_costVarianceOnCostControllerReview` is on one Java and one React test, as the plan intended.
- Not verified by the reviewer: any test, Docker or Flyway run (V6 on a real database), the 662-test result, the frontend results, the deployed BPMN and DMN against `models/`, `VarianceAlertServiceTest` and `DailyCloseWindowTest` in full; the Jira comments (shown to Ahsan first, posted on his yes).

### BPA-66 at e8912d7, 22 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 5 Nits (and one note). The reviewer read BPA-66 in Jira, the plan, REVIEW.md and the backend, BPMN, OpenAPI, application.yml and frontend (non-test) diffs and the Java scenario tests; it ran no suite, Docker or browser and did not read the epic `spec.md` or the React test bodies in depth (author: `WeekApprovalApiTest` 12/12 red at bfb699b and green after; full `./mvnw -B verify` 676 tests, 0 failures; `npm test` 147, lint, format, build and `lint:bpmn` clean; local-stack proof in the plan).
- Checks passed: the 8 `BPA66_` names of the Jira DoD, once each as Java tests (four are also React tests, as the plan intended); `Flow_WeekApproved` and `Flow_WeekCostReviewRequested` are mutually exclusive and the default flow is `Flow_WeekChangesRequested`, so a stray target cannot send an Approved decision elsewhere; the task API check order (404, 403, 409, 400, then the 409 of `WeekDecisionCheck`); the worker's backstop is the same rule as the task API's; `WeekDecisionService.record` takes the period row `FOR UPDATE` before the Locked and segregation checks and the write; `recordApproval` and `recordReason` are no-ops for the same values; the once-per-week cost guard per recipient and channel; the OpenAPI changes against the code; `SecurityConfig` (earned-manhours for project-manager before the `/progress-periods/**` rule); the notice only for its own target; no stale `weekDecision*` variable shows a wrong notice (each PM decision overwrites all three, Approved ends the loop).
- Important, fixed: (1) `aRerunOfRecordWeekDecisionChangesNothing` waited on a predicate that was already true (`n >= audits`), so it proved nothing: it now waits for the second instance to reach `ServiceTask_CompleteWorkPacks`, which it only does after the record step ran. (2) The once-per-week cost guard had never been shown failing for the missing guard (the other tests were red on 404): with the two `existsCostInPeriod` checks taken out of `VarianceAlertService.sendCostAlerts` and `costEmailOnce` (a temporary edit, reverted, not committed) `aSendBackOnALaterDaySendsNoSecondCostAlert` fails, "no second cost alert for the same week, expected: 3 but was: 6"; with the guard back it passes. Say in the PR that the other scenario tests were red on the 404 only.
- Important, for Ahsan and Jira (shown first, posted only on a yes): (3) the BPMN Reference in Jira does not name `ServiceTask_RecordWeekDecision` (`record-week-decision`); a comment proposing "Process_PPC_WeeklyProgressPeriod / UserTask_ApproveWeeklyProgress, ServiceTask_RecordWeekDecision, Gateway_IsWeekApproved (Flow_WeekApproved, Flow_WeekChangesRequested, Flow_WeekCostReviewRequested), Gateway_MergeReview" is not yet posted, and the ASSUMPTIONs (plan Q6 to Q8 and the unsent-lines rule) are not yet in Jira comments. The DoR box for the acceptance of `intent.md` and `spec.md` stays open.
- Nits, left (POC) or fixed: the unsent line row key now includes the status (fixed: a Draft and a Returned line of the same Worker, date and phase no longer collide); on Approved, a `weekChangeTarget` or `weekDecisionReason` sent with it is stored as a process variable although ignored (plan Q8: ignored, not rejected); a second send-back with the identical reason writes no `audit_log` row and `weekChangeTarget` is stored nowhere in the database (plan Q4, accepted); `check()` lets the Project Manager submit while the week is still loading, and a failed `earned-manhours` or `cbs-actuals` call shows empty tables silently (the same behaviour as the BPA-60, 63 and 64 screens); `WeekDecisionService` refuses a Locked week with a job failure while the task API does not check Locked, so a completion on a locked week would end in an incident (unreachable now: BPA-67's lock comes after the approval); Jira "Development" on BPA-66 shows one MERGED pull request from 21 Nov although this branch has none (probably a mislinked key, not checked).
- Note: the daily close check on a later day still sends a cost alert for the same CBS and week (the guard applies to the weekly path only), as BPA-65's once per day and plan Q3 (b); Jira's wording is "once per week per CBS".
- Scenario 1 asserts the instance reaches `ServiceTask_CompleteWorkPacks`, not that `ServiceTask_LockProgressPeriod` runs (plan Q2, BPA-67 proves the lock). Scenario 5's Java test checks the API; "I see both alerts" is covered by the React test.
- Edits to existing tests (say in the PR): `EarnedManhoursApiTest.earnedManhoursEndpointIsForPpcAndCostController` is renamed `earnedManhoursEndpointIsForPpcCostControllerAndProjectManager` and its project-manager assertion goes from 403 to 200 on purpose (a supervisor 403 check is added); `ProcessTestApplication` leaves `RecordWeekDecisionWorker` out of its scan; the React `fakeBackend` helpers of `ApproveCompletion.test.tsx` and `ReviewActualManhours.test.tsx` gained a `variables` option. No stored-value assertion changed.
- Not verified by the reviewer: any test, Docker or browser run; the epic `spec.md`; the React test bodies in depth; FRD-21 §21.7 and §21.8.1 beyond what Jira quotes; the plan's local-stack claims (the Operate state, the deployed-model hash); the Jira comments (shown to Ahsan first, posted on his yes).

### BPA-67 at 63e784c, 22 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Important, 5 Nits (and 3 style nits). The reviewer read BPA-67 in Jira (all 3 comments), the plan, REVIEW.md, the diff and the surrounding writer and worker code; it ran no suite, Docker or browser and did not read the epic `spec.md` (author: red runs at 2afa92e, 15 of 20 red and the 5 expected guards green; full `./mvnw -B verify` 696 tests, 0 failures; `npm test` 148, lint, format, build and `lint:bpmn` clean; local-stack proof in the plan).
- Checks passed: the 12 `BPA67_` names of the Jira DoD, once each as Java tests (plus the same-named React copy of scenario 9), mapped one to one to the scenarios; the green-before-code set (1, 2, 8, 12 and the Java part of 9) matches the plan and the first commit; `HoursLockApiTest` is identical to the red commit and no scenario assertion was weakened after the red run; exactly 100 completes and 99.99 does not (`approved_pct = 100` on numeric(5,2)); a re-run writes nothing twice (the status values and `published_message`; a 409 `ALREADY_EXISTS` counts as published, only that 409); TTL 604800000 ms; publish then record is sound after a crash; a publish failure after the status commit retries safely; no unguarded write path to `workpack_progress` or `activity_progress` (setReported, clearReportedExcept, the approval, setRuleResult, the Earned man-hours, the retraction request rows, all through guarded services), and no lock-order cycle (every writer takes the period row first); the order of the hours checks (Completed 409, Cancelled, values, future date, month 400, week 400); change, delete, amend and upload covered; the task API decision check (Validated and Approved 409, Returned and Rejected allowed); OpenAPI, ADR 0008 and the data model against the code; the summary line.
- Important, decided and fixed: (1) a Draft or Returned line dated in a locked month could not be changed, deleted or sent, and `PrepareHoursSubmissionWorker` stopped the whole Work Pack's send on the first such line (valid lines of other Workers and months blocked; Validated and Approved refused, so a submission with such a line could only be Returned back to the same dead end or Rejected). Ahsan chose to skip such lines at send: `sendable` and `send` leave a locked-month line out (it stays Draft or Returned, never sent); when only such lines are left the step returns to Book hours with "Hours for <MMMM yyyy> are locked". Test first: `aSendSkipsTheLinesOfALockedMonthAndSendsTheRest` red (the send never reached Validate) at 8d32d5e, then green.
- Important, for Ahsan and Jira: (2) the Human-gap log said "None yet" although the plan records the Book hours story (Q8), the QA SQL (Q5) and the demo; the TTL agreement (Q1) is not in Jira (the Definition of Ready item still reads open); the ASSUMPTION comments are shown to Ahsan first and posted on his yes; the REVIEW.md entry is this one.
- Nits, fixed: `ReadCompletionReportWorker` did not catch the Locked-week refusal of `CompletionProgressService.decide` (three retries and an incident, unlike its siblings): it now fails at once with no retries; test first, `aLockedWeekFailsTheReadStepWithNoRetries` red at 8d32d5e, then green.
- Nits, left (POC): the Timekeeper cannot amend the hours of a Work Pack completed while its hours wait in approval (plan Q7; Jira says only "add"), and Returned hours of such a Work Pack are not sent again because the instance has ended at Book hours; scenario 8's new-line refusal carries the story's text before the send and only "still refused" after it (BPA-53's "in approval" first); scenario 11 is tested at the API, not in React; the lock takes effect when `MonthLockJob` runs at 00:10 (BPA-64), not at 00:00; `RecordHoursDecisionWorker` has no month-lock backstop for a decision completed just before the job runs; fully qualified `java.sql` and `java.time` types, and `requireOpen` repeating the "no progress period" text.
- Edits to existing tests (say in the PR): `WeekApprovalApiTest.BPA66_projectManagerApprovesTheWeek` (the instance now ends at `EndEvent_PeriodLocked` and the period is Locked, was waits at `ServiceTask_CompleteWorkPacks` and CutOff) and `aRerunOfRecordWeekDecisionChangesNothing` (the service called twice on the open week, was a second instance at the record step); `ProcessTestApplication` leaves both new workers out of its scan. No stored-value assertion changed.
- Not verified by the reviewer: any test, Docker or browser run (the red-first claims, the exact 8.10 body of the 409 `ALREADY_EXISTS`, the portal view of the summary line, the month-lock and send paths on a running stack); the epic `spec.md`; the Jira PR links; the Jira comments (shown to Ahsan first, posted on his yes).

### BPA-68 at d64b326, 23 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 7 Nits. The reviewer read BPA-68 in Jira (evidence view and its one comment), the plan, `EndToEndRunApiTest`, `DemoRun`, the demo script, the `CompletionReportBuilder` and README diffs, intent.md L40 and L88-91 and `SecurityConfig` for the print route; it ran no test, build or Docker and did not read the `bpa.tasks` allow-lists, the seed or the BPMN beyond the timesheet message lines (author: 3 tests green at the first run; dry run over the API 92 s; the full `./mvnw -B verify` and its rerun are in the plan).
- Checks passed: the three `BPA68_` names of the Jira DoD, once each; scenario 1's four Then lines, scenario 2's Returned "Check E1099", correction and re-send, scenario 3's exact 17 h text and its 120% refusal; the clock instants (16 Nov 09:00, 17 Nov 09:00, 19 Nov 23:59 Riyadh); the script's step order against test 1; the "Not shown" list against Jira (d) word for word and in order; every ASSUMPTION marked, synthetic data only; no production code, model or contract changed.
- Important, for Ahsan and Jira (shown first, posted only on a yes): (1) the script pointed at "the Jira comment on BPA-68", which does not exist: the four write-backs (Q1 the 120% rule, Q5 the 17 Nov clock, Q6 the missing "Not shown" list, Q8 the ASSUMPTION demo data) are still to be shown to Ahsan; the script now points at the plan's Questions 1 and 5 instead. (2) Scenario 3 does not match Jira's last line by agreement (plan Q1 (a)): the Gherkin is Khitaba's to amend, and the DoD line "one test per Gherkin scenario" is fully met only then; the PR lists it. (3) Test-first is not shown: all three tests were green at their first run (BPA-68 adds no production code); the plan predicted scenario 3 "red as Jira reads" and a throwaway run of Jira's literal texts was not made. The PR says so.
- Nits, fixed: the FMS rows are now checked by content (E1021 and E1099, 16/11/2026, 8 h and 7.5 h, or 7 h after the correction in test 2); the Earned man-hours 480.00 is also read from the screen's API, not only from the database; the 120% test also proves the row exists with the reported 40 and no approved %; `@AfterAll` now cancels the instances the class leaves waiting (its Work Pack is WP-000001, as other classes' are); the script says to wait a moment after the assignment upload (rows read "Pending" first), to use Git Bash, cmd or `curl.exe` for the cut-off command, and gives the intent.md line of each "Not shown" item.
- Nits, left (POC): the FMS rows are filtered by Activity A-2301 (the file has no Work Pack column), enough on a reset database; `timesheetInstances(...).get(0)` takes the first running instance of the Work Pack number; no bound on a hung `poll` beyond `CamundaSteps` own 60 s; the portal screens and their labels ("Send to Timekeeper", "Approve week") are not clicked by anyone yet (Human gap); the plan header still names the Jira `updated` of 17 Nov (Ahsan moved BPA-68 to In Progress on 22 Nov 22:59; no content change).
- Not verified by the reviewer: any test, build, Docker or browser run; the `bpa.tasks` allow-lists, the seed and the BPMN flows beyond the message lines; the generated `.xlsx`; CI.

### BPA-69 at 80a259c, 23 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Important, 4 Nits. The reviewer read BPA-69 in Jira (the description and the 3 comments), the plan, the diff (repository, service, worker, BPMN, OpenAPI, data model, tests) and the BPA-67 plan for the comparison; it ran no test, build, Docker or lint and did not run the full suite (author: red run at 07b52d8, 6 of 9 red for the expected reasons; `CbsBlockApiTest` and its four neighbour classes 83 tests green; `lint:bpmn` clean; local-stack check over the API; full `./mvnw -B verify` 710 tests, 0 failures).
- Checks passed: the five `BPA69_` names of the Jira DoD, once each, mapped to the five scenarios, every Then line asserted (scenario 5: a new Book hours task, the `validationMessages` text and the line still Draft); one lookup only (`CbsBlockRepository.closedForProductiveHours`: false for a null CBS and for no row, only `FmsTimesheet` counts, read only); the text built once (`HourLineChecks.cbsClosedMessage`) and used at save, as the upload row outcome and at send; the FEEL branch order and quoting, the DMN unchanged; no other caller of `Sheet`, `HourLineService` or the worker; ASSUMPTIONs labelled; synthetic data only.
- Important, decided (Ahsan, 23 Nov 2026, "keep"): (1) a CBS closed after a line was saved stops the **whole** send (any Blocked line does, BPA-51), where BPA-67 chose to skip locked-month lines; nothing in the POC can reopen a CBS (BPA-70 parked) and change and amend refuse the line too, so the way out is deleting it. Kept as built, recorded as an ASSUMPTION in the plan, the data model note and the Jira comment, and shown by a test: `aClosedCbsLineStopsTheWholeSendUntilItIsDeleted` (one closed-CBS line and one valid line: the send returns to Book hours with only the CBS text, the valid line stays Draft; after the closed-CBS line is deleted the send goes on to Validate hours). That test passes (it documents existing behaviour).
- Important, for Ahsan and Jira: (2) the red-run evidence is in the plan notes, not in the one-line commit message (07b52d8); the local-stack check was over the API, not in the portal: the plan's Human-gap log says so (the upload row was not tried by hand either).
- Nits, fixed: the plan no longer lists a documentation change to `BusinessRuleTask_CheckHoursWithinBudget` (only the send step's text and the `outputElement` changed); the data model note states the whole-send behaviour; REVIEW.md and the regenerated `intent/README.md` are in this commit.
- Nits, left (POC): one `cbs_block` query per line at send (a per-send cache is optional); the `HourLineService` class comment still names BPA-69 among the stories whose rule scenarios belong to BPA-51/69/75 (still true).
- Deploy note (plan notes, PR, Jira comment): a Camunda instance already waiting at Book hours when the new model version is deployed keeps the old `outputElement`, so at send it is still returned to Book hours (same decision) but with no CBS text; new instances show it.
- Edits to existing tests: none. `ProcessTestApplication` unchanged.
- Not verified by the reviewer: any test, build, Docker or lint run; whether `TimesheetFileService` passes the 400 text through unchanged (the upload test asserts it); the deployed BPMN against `models/` (author: whitespace-normalised hash equal); who moved BPA-69 to In Progress (the Jira changelog: Ahsan, 23 Nov 2026 10:24).

### BPA-72 at a04fa88, 23 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Important, 3 Nits. The reviewer read BPA-72 in Jira (evidence view and its comment), the plan, the diff (contract, controller, `WorkPackListRepository`, `SecurityConfig`, the page, list, hook, service, Sidebar, routes, CSS and both test files) and the conventions; it ran no test, build or Docker and did not read the epic `spec.md` (author: red run at c0f5921, 12 of 13 backend tests red with the 501 stub and `notLoggedInIs401` green, all 6 React tests red; full `./mvnw -B verify` 724 tests, 0 failures; the frontend suite 153 of 154 in a full run, the one failure the known `CreateWorkPack` `BPA6_dateToCompleteBoundary` 5 s timeout under load, which passes alone with and without this branch).
- Checks passed: every Jira scenario has a `BPA72_` test (all six in React, five in Java; "open a Work Pack from the list" is a navigation and has no API part), each Then line asserted (scenario 6 loops all eleven personas for 200 and checks POST 403); the filters AND-combine, the status list and ILIKE are parameterised and escaped; the project goes through activity and WBS (the inner joins are safe by schema: `activity.wbs_ref` is NOT NULL and A-2299 has WBS 11031); the Work Pack's approved % and the activity's Earned MH come from the same Locked period and neither join can duplicate a row (UNIQUE keys); unscheduled Work Packs are listed; no create, edit or delete action on the page; types through `src/types/api.ts`, no hand-written fetch; ASSUMPTIONs marked; synthetic data only; no Jira write-back; the GET matcher does not touch the POST rule.
- Important, fixed: (1) the plan promised a Sidebar test and the diff had none (the "Work Packs" link was one line of scenario 6 and "Home" was not asserted): `Sidebar.test.tsx` added (it passes at once, the Sidebar being built already).
- Important, for Ahsan and Jira: (2) the plan was not yet updated: progress, departures, results, the Closed status and the Human-gap log are in this commit; the Jira status was moved to In Progress by Ahsan on 23 Nov 12:17 (changelog).
- Nits, fixed: the contract now says that a field with no value is left out of the JSON and that the approved % is the latest Locked week in which the Work Pack has an approved value (an older week's value is shown, with its week, when the newest has none; also commented in the SQL); the first load sent two identical requests (filters `{}` and four empty texts), now one; a test for `weekEnding=abc` (400) added.
- Nits, left (POC): the name check for "no create, edit or delete" in React is a regex over buttons and links (it could miss an action with another label, e.g. "Add"); search sends one request per key, with no debounce; a status or project filter with no match reads "No Work Packs", not "Work Pack not found" (that text is for a number search, as Jira has it); the line 16 text of the contract ("no department or project scope", BPA-44) is BPA-79's to change.
- Accepted risk (Q1): until BPA-79 every user sees every project (cost-controller, PRJ-140 only, sees PRJ-139 Work Packs); the PR and the Jira comment say so.
- Edits to existing tests: none. `AppRoutes` and `Sidebar` changed; no existing test broke.
- Not verified by the reviewer: any test, build or Docker run, the SQL on a database, the generated `WorkPackListRow`, the epic `spec.md`.

### BPA-73 at d0b984b, 23 Nov 2026 (qa-reviewer)
- Code: 0 High, 5 Important, 8 Nits. The reviewer read BPA-73 in Jira (evidence view and its comment), the plan, the BPA-72 plan, the diff (contract, controller, `WorkPackDetailService`, `WorkPackDetailRepository`, `WorkPackOpenTaskService`, `CamundaTaskClient`, the page, tabs, lifecycle bar, side panel, `TaskList`, CSS and both test files) and the conventions; it ran no test, build or Docker (author: red run at 65b4808, 13 of 14 backend tests red and all 10 React tests red, `notLoggedInIs401` green; full `./mvnw -B verify` at d0b984b 739 tests, 0 failures; the frontend suite 165 of 165 with lint, format and build clean).
- Checks passed: every Jira scenario has a `BPA73_` test with the same name in Java and React, each Then line asserted (scenario 7 against a real Camunda instance driven to `UserTask_ApproveHoursProduction`: `canOpen` false, no task data, 403 on `GET /api/v1/tasks/{key}`); the hours step only for Submitted lines of an open submission; the Workers join cannot duplicate a row; weeks with the activity's Earned MH; the total leaves Rejected lines out; enum values match the CHECK constraints; access open to every group (401 tested, all eleven personas read the detail); unscoped until BPA-79 stated in the contract; ASSUMPTIONs labelled; synthetic data; no create, edit or delete action; typed client and `src/types/api.ts`.
- Important, fixed: (1) the open-task read searched whole processes (capped at the first 100 tasks, so a busy process could drop this Work Pack's tasks and the panel would say "No open tasks"): the Epic 1 and weekly instances are now searched by their instance key, every page is read, and only the timesheet process (no stored instance key before the first send) is read from the process and filtered by its `workpackNumber` variable. (2) History paging was not deterministic for rows sharing a timestamp: the row id is now the last sort key; `historyPagesAreStableWhenRowsShareATimestamp` added. (3) History drops the audit rows of child records that were deleted (phases, materials, time sheet lines, Worker assignments are deleted by Epic 1 and 2 code): stated as a limit in the contract (ASSUMPTION note), and `historyIncludesTheRecordsOfTheWorkPacksChildTables` now tests the line, assignment and progress branches. (4) Missing tests, added: `TaskList.navigation.test.tsx` (the task a user is sent with opens, a key that is not in their list opens nothing), the History "Show more" paging in React, another Work Pack's timesheet task not listed, an Epic 1 task listed, the 400 for a bad page or size; the empty `expect(user).toBeDefined()` removed. (5) History and the print date showed the UTC date: they now show the Asia/Riyadh business date (`showInstantDate`); `theHistoryShowsBusinessDatesInRiyadh` was red first, then green.
- Nits, fixed: `aria-controls` only on the selected tab; the navigation state that opens a task is cleared after use (Back, forward and reload no longer reopen it); the duplicated `two` and `EMPTY` helpers; the task-list assertions of two new tests are element-specific and each test cancels the instances the earlier ones left in the shared engine.
- Nits, left (POC): no roving tabindex or arrow keys on the tabs; a task that completes between the search and its variables read fails the whole panel (503/500) as the task list does; the `audit_log` index is not used by the history query; the history shows raw old and new values of every child table to all eleven groups (Jira says read-only for all and does not mention raw audit values: for the PO to confirm, in the Jira comment); the 400 handler gives the paging text if either page or size is invalid; weak keyword regexes in two React tests.
- Plan departures (recorded in the plan): `WorkPackHistoryRepository` was not made (the history is in `WorkPackDetailRepository`); `SecurityConfig` needed no rule (`anyRequest().authenticated()` covers the reads); new `workpack/WorkPackDetailService` and `WorkPackListMapper` (the list controller now uses the mapper); the named probe test `searchWithoutAGroupIsAllowedForTheServiceUser` was not written separately: the scenario 7 and Epic 1 and weekly task tests prove the search without a candidate group against the real engine with the service user's existing `READ_USER_TASK` permission.
- Edits to existing tests: `WorkPacksPage.test.tsx` `BPA72_openWorkPackFromList` (its fake backend now answers the detail of WP-000457, as the placeholder page is gone); `Sidebar`, `TaskList` and other tests unchanged.
- Not verified by the reviewer: any test, build or Docker run, the browser, whether the search without a candidate group works against the real engine, `frontend/CLAUDE.md` and REVIEW.md format in full.

### BPA-74 at b3926fb, 23 Nov 2026 (qa-reviewer)
- Code: 0 High, 1 Important, 5 Nits. The reviewer could not read Jira (Atlassian MCP overloaded on three calls), so the scenario wording and the `updated` time came from the plan's copy; it read the plan, the diff (V7, worker, service, repositories, contract, `PersonaSync`, tests, docs) and the BPMN timers. It ran no build or test.
- Checks passed: all five Jira scenarios have a `BPA74_` test with the right Riyadh/UTC times, every Then line asserted (exactly 48 h sends, 47h59 does not); the newest round at the step is chosen, a Returned or Rejected round has stage Closed and never reminds; the key, the partial unique index and the ON CONFLICT clause match; the in-system row is committed first, a mail failure is not caught; V7 defaults old rows to DrawingRevision; the BPMN is unchanged and the worker's headers match the model.
- Important, fixed: (1) the BPA-73 Work Pack history read every `notification` row, so a reminder would show as a drawing notice with no drawing ("undefined revision undefined" on the screen): both queries filter `kind = 'DrawingRevision'`; test `anHoursReminderIsNotAHistoryNotice` red first.
- Nits, fixed: WARN when the group read is empty (a missing GROUP READ loses every reminder silently); test for the Riyadh date near midnight UTC.
- Nits, recorded in the plan: the "member with no email" case cannot occur (NOT NULL email, FK) and its test was not written; three test names differ from the plan; REVIEW.md and `intent/README.md` come with the closing commit.
- Not verified by the reviewer: Jira, any test or build, whether Jackson omits null fields (the test `aReminderDoesNotSpoilTheDrawingNotices` relies on it; it passed in the full run), the other notification tests (green in the full run: 755 of 755).

### BPA-75 at de56ae4, 24 Nov 2026 (qa-reviewer)
- Code: 0 High, 0 Important, 5 Nits. The reviewer read BPA-75 in Jira (evidence view and its 2 comments), the plan, the full diff (repository, service, checks, worker, BPMN, contract, data model, `WorkerLeaveApiTest`) and REVIEW.md. It ran no build or test.
- Checks passed: the four `BPA75_` tests map to the four scenarios, every Then line asserted (exact text, no line saved, the other upload row saved, Draft), the two guards pass before code and say so; both ends of the leave inclusive, the whole day, overlapping rows harmless; the badge in the message is the Worker's `employee_ref` at save and at send; CBS before leave; every path that saves a line goes through `checkBudget`; the FEEL branch is valid and `workerOnLeaveMessage` cannot be null when WORKER_ON_LEAVE is returned; no test or demo books E1203 or relies on the seeded leave.
- Nits, recorded in the plan, no code change: an instance already waiting at Book hours keeps the old model (a Blocked send with a null message until the model is redeployed); the Timekeeper's amend is refused on a leave day (the plan's Q3 ASSUMPTION); the stray comma in the data model note follows BPA-69; the operation text of `POST /timesheet-files` does not mention the leave outcome; the extras have no `BPA75_` prefix.
- For Ahsan and Jira (shown first, posted only on a yes): the SOR Notes contradict the built table (Q1, a comment to Khitaba); scenario 4 is a no-row test (Q2); the ASSUMPTIONs (change and amend refused, CBS before leave, whole-day inclusive).
- Edits to existing tests: none.
- Not verified by the reviewer: any test or build (full run after the review: 768 of 768), `lint:bpmn` (clean, run here), the local E1203 check (run here over the API, not in a browser).

### BPA-76 at 8db0b5d, 24 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Important, 6 Nits. The reviewer read BPA-76 in Jira (evidence view and its one comment), the plan, the full diff (contract, controller, repositories, `SecurityConfig`, `PersonaSync`, the two test classes, the frontend feature, page, route, Sidebar and layout), ADR 0005 and the data model note. It ran no build, test, lint or format check.
- Checks passed: the five Jira scenarios each have one `BPA76_` test in Java and in React with every Then line asserted (the audit rows per business column with ppc-team as the user, the exact message texts, the 403 on POST and on `GET /users`, nothing saved on a refusal); one matcher covers every method of every new path, ahead of `anyRequest().authenticated()`, with CSRF on POST and DELETE; the order of checks is user 404, project 400, duplicate 400, with `ON CONFLICT DO NOTHING` as the backstop for two concurrent assigns and the row and its audit rows in one transaction; the PPC Team editing itself has a test; the Sidebar prop flow keeps the bare-render test valid; no test pins routes or the group list apart from `PersonaSyncTest`.
- Important, fixed: (1) the 503 for an unreadable Camunda group had no test: `UserControllerEngineDownTest` (controller alone, failing group client) asserts 503, `application/problem+json` and the text; it passed at once. (2) The last-project note promised a re-seed that cannot happen for a user with no `projects:` in `personas.yaml` (project-engineer, the user of every Jira scenario): reworded "…again, if it has any (ADR 0005)", in the data model note too; red first.
- Nits, fixed (red first): a double click on Assign sent two requests (one change at a time now); a JSON NUL in `projectRef` answered 500 (now 400 with Jira's text; my first test sent a raw NUL, which Spring rejects as unreadable, and wrongly looked fine, so the reviewer's prediction was confirmed only once the test used the JSON escape). Nits, fixed: the redundant `?? []`, a spinner while the projects load, a comment on `PersonaSync.GROUPS` being public, the plan's lists.
- Nit, left (POC): a project removed from `project_job_code` between the existence check and the insert would be a 500 (the seed never deletes).
- Also found while fixing, not by the reviewer: Postgres ordered `timekeeper` before `time-method-analyst`, so the users list is ordered `COLLATE "C"` (the code changed, not the test).
- Edits to existing tests: `PersonaSyncTest.expectedServicePermissions` (four GROUP READ lines). `Sidebar.test.tsx`: two tests added, the existing one untouched.
- Not verified by the reviewer: any test, build, lint or format run (full backend 779 of 779 on 8db0b5d, frontend 181 of 181, lint, format and build clean after the fixes, run here), that the red runs happened as stated (commit 428b0d7 holds them), the status history of Jira (the Ready move), and behaviour in a browser (the screen was not clicked by me; the API behind it was run on the local stack).

### BPA-77 at ff1b783, 24 Nov 2026 (qa-reviewer)
- Code: 0 High, 1 Important, 5 Nits (3 more counted, not listed). The reviewer read BPA-77 in Jira (evidence view and its 2 comments), the plan, the full diff (contract, V8 and the seed, the `scope` package, the repository, controller and security matcher, the React feature, page, route and Sidebar, the tests, the data model and SOR matrix notes) and the BPA-76 plan. It ran no build, test, lint or format check.
- Checks passed: the four Jira scenarios each have a `BPA77_` test in Java and in React with every Then line asserted (PRJ-139 only; PRJ-142's rows in all five tabs, none of PRJ-139's; each tab's system of record equal to docs/03; the 403; the empty-state text); the joins (activity and CBS through the WBS, drawing through `project_ref`, reservation and cutting sheet through the drawing) cannot multiply rows or leak another project's data; the LATERAL latest revision follows the rule of `ReleaseInputsRepository`; V8 is nullable with an FK and the seed's row-wise `IS DISTINCT FROM` handles NULL; the new matcher sits before the ppc-team one and `/api/v1/projects` stays exact; one rule for all eleven personas and the session user is the only input; the BPA-6 reference lists are untouched and the guard test is honest; hooks run before the early returns and the query cache is cleared on logout.
- Important, left for Ahsan: the new package `com.lcs.star.bpa.scope` is not in backend/CLAUDE.md's list (09 S23, LOCKED). Kept (the list is already not followed: `timesheet`, `progress`, `workpack` and others exist, and a LOCKED decision is not mine to amend); the PR asks Ahsan to accept it or name `persistence/` or `api/`.
- Nits, fixed: the missing negative tests (401 without a session on both paths; a wrong-case reference refused like an unknown one; both passed at once, guards); the plan's `scope/` paths and "9 of 10". Nits, no code change: a picked project that leaves a refetched list (cannot happen today: no refetch path); the SOR texts repeated as literals in the tests (independent of the controller constants); an over-long reference echoed in the 403 text (JSON-escaped); no arrow keys on the tabs (as BPA-73).
- Also found here, not by the reviewer: the first full frontend run, started while the backend tests ran, had four 5-second timeouts (ApproveCompletion, TaskList, CreateWorkPack twice); on an idle machine only `CreateWorkPack > BPA6_dateToCompleteBoundary` timed out (189 of 190), and the file alone passes 9 of 9. The local database held a cost-controller PRJ-139 row that `personas.yaml` does not give; it was taken away through the BPA-76 API for the check and given back.
- Edits to existing tests: `FlywayBaselineTest` (V8 "drawing project" in the list); `Sidebar.test.tsx`: three link tests added, the existing ones untouched.
- Not verified by the reviewer: any test, build, lint or format run (backend 797 of 797 on ff1b783, frontend 189 of 190 with lint, format and build clean, run here), the trailing-slash, semicolon and HEAD paths at runtime, whether BPA-76's test guards `/api/v1/projects` for non-ppc-team users (it does: `otherPersonasCannotReadOrRemoveEither`), and the screen in a browser (the API behind it was run on the local stack).

### BPA-78 at d281dde, 24 Nov 2026 (qa-reviewer)
- Code: 0 High, 3 Important, 6 Nits. The reviewer read BPA-78 in Jira (evidence view and its comment), the plan, the full diff (contract, controller, client overload, validator and worker, allow-list, personas, the new and the edited tests, the React picker, TaskList and the Create screen's filter, the docs) and BPA-77's `ProjectScope`. It ran no build, test, lint or format check.
- Checks passed: the two Jira scenarios each have a `BPA78_` test in Java and in React; the order is group, body (400), project (403), then Camunda; an unknown project gets the same 403; the write allow-list has no `projectRef` and `variables()` never sends it; an instance started before BPA-78 is skipped by the save check; the activity-to-project query follows the documented joins; every test that starts a Work Pack goes through `AssignmentFlow.startWorkPack`; `TaskList` makes no `/me/projects` call for other groups; the reference lists are untouched.
- Important, fixed (red first): (1) a JSON NUL in `projectRef` answered 500 (`ProjectScope.allows` now says no to a blank or control-character reference without asking the database, for the start and for BPA-79; my first test sent a raw NUL byte, which Spring rejects as an unreadable body (400), so the predicted 500 only showed once the test used the JSON escape). (2) "no process instance starts" was asserted by counting instances through Camunda's eventually consistent search, unsound in both directions (the Camunda is shared by the test classes): the refusal tests now use a Mockito spy on `CamundaProcessClient` and verify `start` is never called. (3) the plan's files table and departures did not match the diff: now they do (Departures 3 to 5).
- Nits, fixed: the duplicate JSDoc above `StartResult`; a test that the Create task cannot write `projectRef` (a guard); the unreadable-body refusal is logged. Nits, recorded, no code change: Confirm Workpack still shows every activity (the save step still refuses another project's activity there; no Confirm-path test); the React scenario 2 is the UI twin of "posts for PRJ-142" (a list that still offers PRJ-142 and a backend that refuses it); the Java `BPA78_pickerListsOnlyAssignedProjects` is a declared guard; "Project is required" is also the text for an unreadable body (ASSUMPTION, labelled); the deploy notes (persona sync seeding, instances started before BPA-78).
- Also found here, not by the reviewer: the first full backend run was stopped at 65 of 86 classes after `ReleaseCheckApiTest` timed out waiting for the release check (a 2849 s class, a stall no 60-second poll can explain; the class passes alone 11 of 11 in 195 s on this branch); the rerun, alone, was 799 tests with 0 failures and one Docker startup error in `Epic2DecisionTablesProcessTest` (passes alone, 16 of 16). The frontend suite showed changing 5-second timeouts at the default parallelism; 196 of 196 with two workers, and the long TaskList flow now has a 15 s timeout.
- Edits to existing tests: `AssignmentFlow` and the nine classes that start a Work Pack (`ConfirmWorkPackApiTest`, `SignOffApiTest`, `ReleaseCheckApiTest`, `ScheduleApiTest`, `PrintApiTest`, `HourJournalHeaderApiTest`, `WorkPackApiTest`, `DemoRun`) now start for PRJ-139 with the analyst's rows seeded; `AuthApiTest` (mocks the two-argument start, posts the project); `PersonaSyncTest` (the analyst's two rows, 7 in any order); the React `TaskList.test.tsx` and `CreateWorkPack.test.tsx` fake backends (and a 15 s timeout on the long TaskList flow).
- Not verified by the reviewer: any test, build, lint, format or type check (run here, see the plan), CSRF on the start (read from the filter order only), the BPA-68 dry run in the portal (run here over the API), BPMN against the deployed model (no model change), and the unread bodies of `UserProjectApiTest`, `Bpa48MigrationTest` and `DigitalTimesheetApiTest`.

### BPA-79 at 99f84b8, 25 Nov 2026 (qa-reviewer)
- Code: 0 High, 2 Important, 4 Nits. Read-only review (no build or test, Ahsan's rule for this story); Jira was not read (the reviewer's session had no sign-in), so the Jira text is the plan's quote of it.
- Checks passed: list filter (null = not scoped, empty = no rows without a query, `ANY (?)` after which `?project=` can only narrow); `Header.projectRef` fails closed (null gives 403); `readable()` on all three BPA-73 reads with 404 before 403; no change to SecurityConfig, BPMN, DMN or migrations; the two Jira scenarios have a `BPA79_` test each in Java and in React; red-first is stated honestly; every invented rule is marked ASSUMPTION.
- Important, fixed: (1) the open-tasks description in `api/openapi.yaml` had the BPA-79 sentence spliced into the middle of an existing one (my edit); it is now a line of its own at the end; (2) the plan's file table did not match the diff (`WorkPackDetailService`, `AssignmentFlow`, `WorkPackList.tsx` comment; `WorkPackResult` is in `workpackService.ts`, not `workpacks.types.ts`): updated in the plan.
- Nits: (1) 404 before 403 lets a user probe which numbers exist, and the 403 names the other project: accepted in the plan's Risks, stated in the PR. (2) the persona ASSUMPTION comment was repeated six times: now one comment above the users. (3) the unscoped list was incomplete: `GET /api/v1/progress-periods/{weekEnding}/workpacks` and the hours-submissions reads also show other projects' work; added to the proposed follow-up story. (4) the 403 fallback UI text `'You cannot open this Work Pack'` was unmarked: marked ASSUMPTION.
- Edits to existing tests: `AssignmentFlow` (a helper that gives every persona PRJ-139 and PRJ-140), `WorkPackListApiTest` and `WorkPackDetailApiTest` (call it), `PersonaSyncTest` (19 rows, any order), React `WorkPacksPage.test.tsx` and `WorkPackDetailPage.test.tsx` (fake backend with a PRJ-142 Work Pack and a 403 path; existing tests untouched).
- Not verified by the reviewer: any test or build (the 54 backend and 20 frontend results are mine, targeted only; the whole suites run in CI), the `String[]` to `ANY (?)` binding at runtime (the recorded green run covers it), the local portal check.

### BPA-83 at 4b92255, 25 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Important, 5 Nits. Read-only review (no build or test, Ahsan's rule for this story); Jira was not read by the reviewer (no sign-in in its session), so the Jira text is the plan's quote of it.
- Checks passed: V9 matches the approved DDL; the BPMN message start event, flow, lane and diagram; the contract answers; the order of the checks (setting, week, reason, status) and the setting gate first, before any database or Camunda call; the route is project-manager only for every method and sits before the catch-all; one audit row per changed column with exactly one `reopen_reason`; the other readers and writers of `progress_period.status` behave for Reopened (baselines skip the week while it is Reopened, hours stay closed, BPA-60 keeps the next week waiting, the Work Pack detail lists the new instance's tasks); five Jira scenarios have a `BPA83_` test, the sixth (certificate, Epic 3) is out of scope with no test; the 3 React tests.
- Important, fixed: (1) scenario 5 did not assert the recalculated Earned MH (now actual % 51.67 and 620.00); (2) the old `locked_at` audit was only `isNotNull` (now equals the first lock's time); (3) scenario 1 did not assert the cleared and audited `week_approved_*` (now does); (4) any Camunda 404 was reported as "already being approved" (now "could not be reopened; try again", ASSUMPTION, and logged; red first).
- Nits: fixed: Cancel clears the reason and the error; the `useAuth` import order; the SOR matrix amendment order. Recorded: no maximum length on the reason (none invented); `V9`'s header names §3.1 for §13.3.1 (the file is applied, so its checksum is kept); only the detail query is invalidated after a reopen; one extra `SELECT` per lock.
- Also found here, not by the reviewer: the message start event allows one active instance per correlation key, so the tests cancel the instances they start (a leftover instance made the next test's reopen answer 409).
- Edits to existing tests: `FlywayBaselineTest` (V9 "progress period reopen" in the list); `Bpa13CorrelationChecksTest` (one check added, the existing one untouched); `WorkPackDetailPage.test.tsx` (the fake backend answers the reopen and a Reopened week; three tests added).
- Not verified by the reviewer: any test, build, lint or format run (backend 9 classes and React 23 tests passed here, targeted only; the whole suites run in CI), Jira, whether the compose variable binds to the setting (proved here: the container sees it and the default 409 returns with it false).

### BPA-125 at 4e22197, 27 Nov 2026 (qa-reviewer)
- Code: 0 High, 4 Important, 5 Nits shown (5 more counted). Read-only review (no build or test); the reviewer could not read Jira (no sign-in in its session), so the scenarios are the ones quoted in the plan, and the epic's intent and spec and the UI decisions U-D84 to U-D104 are not in the repo.
- Checks passed: the five Jira scenarios each have one `BPA125_` test with every Then asserted; the `BPA124_` dark-mode tests; `ProtectedRoute` and `AuthContext` untouched; the password is cleared after the call and nothing is logged or stored; no test accounts; dark mode is white by default, not stored, and `.dark` is only on the shell (Sign in is never dark); the Sign in card, fields, error box, button, focus ring, `.dark` rule, 640 px breakpoint, top-bar icons, 52 px tile, page-header sizes, menu item, avatar and drawer match the templates; the persona names, departments and initials are marked ASSUMPTION; dependencies changed only Barlow to Manrope and Nunito Sans; no backend or contract change.
- Important, fixed (red first): (1) the phone drawer stayed open after a menu link was tapped (`Sidebar` `onNavigate`; Escape also closes it); (2) `--plate` became white, hiding the row hover, context panel and return notice of the existing screens (now `#f2f4f7`; `.task-sheet` has the card edge; the error notice uses the danger tint); (3) stale docs: `frontend/README.md` fixed, `frontend/CLAUDE.md` (Barlow, yellow focus) and ADR 0017 (Barlow) left to Ahsan; (4) the plan's files table and Questions section corrected.
- Nits, fixed: a wrong login marks the username field and links the message to it, and typing clears it; "1 assigned project" (the template's plural slip is not copied). Recorded: no focus move or trap in the drawer (the template has none); in dark mode the fixed drawer sits against the shell, not the screen (a CSS `filter` on an ancestor); "Logged in as" and the group list are gone, so BPA-43's same-user-and-group display is not asserted any more (the templates show neither); the legacy token aliases remain on purpose.
- Also found here, not by the reviewer: my first splice of the new tests landed inside an existing test (the count of tests showed it: 14, not 18); repaired before the red run.
- Edits to existing tests: `App.test.tsx` and `Session.test.tsx` (labels "Sign in", "Logout", "Username or password is incorrect"; the persona name replaces "Logged in as" and the group list). No other existing test.
- Not verified by the reviewer: any test or build (219 of 219 and the build passed here), Jira, the by-eye check at 1440 px and 390 px in light and dark mode (owed, a person's).

### BPA-126 at e6789aa, 30 Nov 2026 (qa-reviewer)
- Code: no logic, security or data findings (backend, contract and models untouched).
- Important (3, all Compliance; none touched the code):
  - `intent.md` and `spec.md` of the epic are in the plan but not in the diff: deferred until Ahsan pastes them (`claude/29`, `claude/30`); recorded in the plan.
  - Sc.7 says "the backend returns 403"; the tests prove the route guard and a stubbed read 403 only. Result reported as 5 met, sc.7 met in the UI only, sc.2 NOT MET; Ahsan to accept in the PR; Khitaba's wording is open (D16, C19).
  - "Files that change" did not match the diff: the plan now lists the built files, the added files and the unedited tests.
- Nits (5), not fixed: first known group only for the menu; `/api/v1/tasks` read under two query keys; no loading or error state on the Schedule list; "My tasks" as parent when no base trail is unsourced (now an ASSUMPTION in the plan); the Sidebar rewrite removed the old BPA-76 tests (named in the plan). 2 more not listed: plan header "Story last updated" is 27 Nov (Jira 30 Nov is the status move only); the Sidebar uses `Link` with a manual `aria-current`, not `NavLink`.

### BPA-137 at 346cf5f, 30 Nov 2026 (qa-reviewer)
- Code: no security or data findings (UI only; backend, contract, models untouched).
- Important (2, Compliance): (1) scenario 2 says "with Clear all filters"; the button shows only where a page has filters (D17), so Dashboard and My tasks show none: reading recorded in the plan, to be accepted in the PR, Jira wording proposed; (2) `Icon.tsx` missing from the plan's file table: added to the plan.
- Bug (fixed red first): Time sheets kept the old error on screen while "Try again" was pending; now the skeleton shows.
- Nits (4), not fixed: Schedule ignores a failed tasks read; a failed poll can flash the error state; `docs/adr/0017-frontend-architecture.md` still lists `Spinner` (ADR, Ahsan's yes needed); redundant `(data ?? [])` in `WorkPackList`. Fixed: stale line 242 of the screen map.

### BPA-134 at 255be65, 30 Nov 2026 (qa-reviewer)
- Code: no logic, security or data findings (UI only; the backend is untouched; the matched 404 texts equal `PrintController`'s).
- Important (2, Compliance, both known): sc.1's PDF-text Thens (sign boxes, Traceability No., signature lines, "Page 1 of 1") and sc.3 ("Cutting sheet: Not available") are NOT MET because the backend PDF does not print them; no `BPA134_noCuttingSheet` test here. The PR says "2 of 3 scenarios have a test here"; a BPA-10 template Task (about 2 points, backend) or a Jira rewording closes them.
- Nits (5): dead first-pass CSS and a duplicate media query (fixed); hard-coded dot colours (fixed, tokens); "Assignment files" always green as in the template; a print missing from the project-limited list shows "–" and "Scheduled"; the Print list page, toolbar link and routes go beyond the three Jira scenarios (stated in the PR).

### BPA-135 at 4781f9b, 30 Nov 2026 (qa-reviewer)
- Code: one bug (fixed red first), no security or data findings (UI only; backend, contract and models untouched; BPA-50 tests unedited).
- Important (3): (1) sc.4 NOT MET and sc.2 partly: no read returns a Worker's leave; the PR says "4 of 5 met" and a leave-read Task (backend, about 1 to 2 points) is proposed, not created; (2) bug, fixed: a failed refetch after "Save hours" unmounted the day view and lost what was typed; (3) the plan's `useWorkPackWorkers.ts` was not created and REVIEW.md and the index were not yet edited: recorded in the plan, done in this commit.
- Nits (4), not fixed: "16 h" and "of 16 h max" in two elements; "Clear all" then "Save hours" deletes booked lines without a confirmation; the unchecked phase cast; `boxMessage` computed twice.

### BPA-127 at 6ad0b32, 30 Nov 2026 (qa-reviewer)
- Code: two bugs fixed (an impossible range still sent reads; Average completion counted Work Packs with no locked week as 0 %).
- Important (3): (1) the nginx `/mock` block proxied all of WireMock including its admin API: now only GET of the three dashboard paths; it is still in the compose-built image, so a production image must drop it (recorded, not separated); (2) the mock defaulted on: now off unless `VITE_DASHBOARD_MOCK=true` (dev env file, compose build argument, tests); WireMock ignores `project` (demo only); (3) `BPA127_countsFollowTheDateFilter` set the default range, so it proved little: a test now changes the range, and the PR says the counting of "4 inside, 2 outside" is step 2's backend test.
- Plan versus diff: recorded in the plan (files not in the plan; `docs/04` and `09 S2` not amended; `OpenTasksPanel` unchanged).
- Nits (3), not fixed: tasks of a deselected project may show when their Work Pack is not in the list; "Last 4 weeks" untested; the Notifications tile is inert with no hint.

### BPA-128 at 023a189, 30 Nov 2026 (qa-reviewer)
- Code: no wrong behaviour and no security finding; the extraction of `WaitingCards` is behaviour-neutral; the 48 h boundary (47 not red, 48 and 55 red) is tested.
- Important: none.
- Nits (4), 3 fixed: one status-colour map (was two); the BPA-128 row of the screen-map gap table had a third cell (merged into the gap cell); the plan dates said 1 Dec (now 30 Nov). Accepted as designed: `aria-current` on the own card (a button; support is uneven).
- Scenarios: 4 in Jira, 4 tests; three passed before the code (guards), `BPA128_ownCard` was red. Jira's " · " between role and task is not drawn (the template's two lines): said in the Jira comment.

### BPA-129 at 9779cde, 30 Nov 2026 (qa-reviewer)
- Code: one minor bug fixed red first (a blank search drew an empty chip); no security or data finding (no endpoint, backend or secret change).
- Important: none.
- Nits (5): the Tasks pending label map is a guess (ASSUMPTION; counts and lists can differ, to be commented to Khitaba, not posted); three extras were written alongside the code; three planned extras are covered by existing tests (recorded); a blank search chip (fixed); the plan header stamp (refreshed) and the approval record in the blockquote.
- Scenarios: 5 in Jira, 5 tests; two chip tests red first, three guards. "No rows match" and "TS-7709" are proposed to Khitaba, not applied.

### BPA-130 at 2d75d1c, 30 Nov 2026 (qa-reviewer)
- Code: one bug (Man-hours drew four zero tiles beside "Clear all filters" when a Phase filter left no match); fixed, not red first (the demo data cannot produce a stale selection, so no test can show it; recorded in the plan). No security or data finding: no endpoint, no backend code, no secret; the nginx `/mock` allowlist gained exactly `time-sheets`, GET only.
- Important (3, all fixed): the plan was not updated with the departures (now updated and Closed); focus did not move to the first group on open (red first, `movesFocusToTheFirstGroupWhenItOpens`, then fixed); the Man-hours tiles above.
- Nits: nginx comment said "three" reads (fixed); `SOURCES` had no `timeSheets` entry (added); "Select all" in a searched group selects every value, not only the shown ones (recorded); "Plan (P6)" shows "No plan data" under a Phase filter (recorded); no test proves the filter is lost on logout (the layout unmounts; not tested, recorded).
- Scenarios: 4 in Jira, 4 tests, red first in e6e77ff. One edit to a BPA-130 test after its red commit (a `getAllByRole` for the doubled "Dashboard" link): disclosed in the PR. "No rows match" is shown as the C18 persona text; the wording is proposed to Khitaba, not applied.
- Not checked by the reviewer: the 390 px sheet and the templates by eye; a live run of the WireMock stub.

### BPA-136 at 0ad3158, 1 Dec 2026 (qa-reviewer)
- Code: one latent bug fixed red first (the page index was not clamped when the rows shrink: an empty page and "11-8 of 8"; `PagedList.test.tsx`). No security or data finding: no backend, no contract; nginx `/mock` regex anchored with `limit_except GET`, `/__admin` unreachable.
- Important (1, fixed): the plan was not updated for the departures and "plan unaffected" in 0ad3158 was false (Pager, PagedList, CSS, per-table alignment); plan updated and Closed.
- Nits: Type column was right-aligned on Manpower (fixed, per-table alignment); pager is a plain `div` with no live region and focus drops on the last page (recorded); with all projects deselected the table block shows nothing (recorded, as the sections); the subtitle count is the total, not the searched count (per plan).
- Scenarios: 3 in Jira, 3 tests plus a guard-marked scenario 3; nine extras. Demo data checked against the sections: 6 Work Packs add up to 3000/1200/1290; 18 Workers are 12 Direct Hire and 6 Rental (Welder 6/3, Fitter 4/2, Rigger 2/1), 2 on leave.
- Not checked by the reviewer: the 390 px layout and the templates by eye.

### BPA-133 at d19c05a, 1 Dec 2026 (qa-reviewer)
- Code: no bug found. No security or data finding: no backend, no contract; synthetic "Worker E…" names; the nginx `/mock` allowlist stays GET-only and anchored (`nginx -t` and a call through nginx not run).
- Important (2, not decided by the build, for Ahsan, Khitaba and Faraz): scenario 1 says "click Worker E10402" and "M. Ali": built as a "View" action and "Worker E10402" (plan Q1, Q2; the Jira wording change is proposed, not posted); "Any user" is built as any persona with Manpower (route guard) until BPA-131 adds the project Workers section (plan Q5).
- Nits: alignment rule hit Phase in Time sheets (fixed, scoped per table and header); plan lists a WorkerDetail component test and a PagedList edit that were not needed (recorded); the Gherkin badges E10402 and E10406 are only in the test fakes, the demo uses E3001 to E3018 (recorded); approval record is the plan header (Ahsan, 1 Dec 2026).
- Scenarios: 4 in Jira, 4 tests plus 7 extras and a ListTable test; scenario 3 is met on demo data only. Not checked by the reviewer: the suite, the 390 px layout and the templates by eye.

### BPA-122 at 4e7b289, 2 Dec 2026 (qa-reviewer)
- Security: **important, fixed red first**: the filter acted only when every group was `leadership`, so a leadership user in any other (unknown) group was unrestricted; it now holds unless the user is in another known group (`LeadershipScopeFilterTest`). Path and method analysis (reasoned by the reviewer, then pinned by tests): HEAD, OPTIONS, trailing slash, longer path and case are refused; the firewall rejects `//`, `;` and encoded dots; the dashboard matcher sits before the other rules and gives other groups 403.
- Important (open, for Ahsan): ADR 0005, 09 (L9, S6, S22), data-model and the contract descriptions still say eleven personas and do not record the filter; not amended without an explicit yes.
- Nits fixed: POST login allowed for a held session; the dashboard refusal loops every other group; the docs/03 amendment line is in date order; comments in `UserController`, `UserControllerEngineDownTest`, `PersonaSyncTest`. Left: stale "eleven" in older javadocs.
- Plan: dropped items recorded in section 9. Scenarios: BPA-118's (200 on the dashboard, "lands on the dashboard") are not met here by design. Not checked by the reviewer: the suites, the stack, a manual sign-in as `leadership`.
- Added after the review (Ahsan, 2 Dec 2026): the leadership Dashboard no longer reads the forbidden task, Work Pack and notification paths (red first, `LeadershipDashboard.test.tsx`); see the plan, section 9. Frontend suite 395 tests; two timing flakes under load (`BPA6_dateToCompleteBoundary`, `BPA50_gridShowsTheOpenWeekUpToToday`) pass alone.

### BPA-131 at 8450d5a, 2 Dec 2026 (qa-reviewer)
- Code: no bug found. Access checked: `SUB_PAGES.project = ['leadership']` behind `ModuleRoute`; supervisor and ppc-team get the denial page and make no project read (tested); the `/mock` reads are unauthenticated demo reads (the BPA-127 exception, GET only, anchored); no backend 403 can be proved (WireMock).
- Important (3, fixed): the stubs contradicted themselves (facility rows did not add up to the totals): regenerated and checked; the 700 ms lock was only tested from the pass side: a test inside the window added; scenario 2's test over-claimed: relabelled, and the Discipline filter's absence recorded (the story's filter is not in the portal).
- Nits fixed: reduced-motion scroll; same persona expression in the list and the page. Left (recorded in the plan): focus not moved to the target heading, `aria-current` value, first-in-band wins, a one-item menu for a non-live project.
- Plan: `useScrollSpy` is in `SectionMenu.tsx`; Work Pack column plain text and heading anchors recorded as departures. Not checked by the reviewer: the suite, nginx, real scrolling, 390 px, the template by eye.

### BPA-139 at 8435da9, 2 Dec 2026 (qa-reviewer)
- Code: the seed was **fixed red first** for the live 16 h daily rule (22 Worker-days over, found by parsing the seed) and no longer seeds a CBS snapshot (the nightly month lock job would collide with it). The `agency_flag` re-assertion is partial (the demo file only re-runs when edited). No security or data finding beyond the seed: filter and group rule checked (regex, trailing slash, case, HEAD/POST), no test profile loads the seed, Work Pack numbers do not collide with the sequence, V10 constraints and Flyway order are right.
- Important, for Ahsan: (1) the seeded open week 19 Nov collides with the end-to-end demo's step 10 (reviewer recommends dropping it; kept as built with a documented DELETE); (2) the seed loads under `local`, the compose default, so the QA server also gets it (the Story says showcase; no separate switch).
- Compliance fixed: ADR 0005 line "eleven" marked as history, plan timestamp, test tightening (project paths exactly 404, CTE filter). Scenario 4's 200 is not met until BPA-143 (decided). `09-architecture-decisions.md` is deliberately not amended.
- Not checked by the reviewer: any execution (its SQL findings were read from the seed; the 16 h finding was then proved by the new test).

### BPA-140 at 3151cdf, 2 Dec 2026 (qa-reviewer)
- Code: no important finding; no wrong-result bug in the SQL, scoping, 400/403 or SecurityConfig rules. Fixed after the review: the weeks-waiting card and row now give zero for a user with no project (test added; the weeks themselves stay global by design), a Camunda task with no key is skipped and no longer drops both Camunda cards, the stale Phase subtitle, and a boundary test (the start and end dates count). The two new backend tests were not shown red first (the boundary one passes on the existing code).
- Open, for Ahsan: the Camunda search has no timeout (a slow Camunda would block the work read; the adapter is shared, not changed here); past 2000 open tasks the Camunda cards undercount (logged, not shown); Earned reads the last Locked week of any project (an earlier week with data is not used); earned per Work Pack is rounded to 0.1 h.
- Plan: section 9 corrected (the seed-based test, the unedited page files and the manual persona run were not done: see there). The new frontend tests were written after the change (departure from the test-first rule).
- Scenarios: 6 in Jira, 6 tests plus 13 extras and the Camunda spike test. Not checked by the reviewer: Jira, the suites, a manual persona run, the 390 px layout.

### BPA-141 at ce8ee9c, 2 Dec 2026 (qa-reviewer)
- Code: no important finding; project scoping on every query, the leave overlap (a leave ending on the last selected day counts), non-Rejected lines for "Workers", in-approval only at the three open stages, 404 before 403 and the security rule were all checked and are right. Fixed after the review: the Manpower chip assertion in `DashboardLiveReads.test.tsx` is inverted (it had been replaced by a comment), and the badge handler in `DashboardController` says it is only for `badgeNo`.
- Open, for Ahsan, Khitaba and Faraz: the Workers-row `hours` counts every non-Rejected line, so it can differ from the Worker page's Approved and In-approval totals (ASSUMPTION Q4); any 403 on the Worker page reads "not in your projects" (Q3); any of the seven groups can tell whether a Badge No exists (404 vs 403, as the contract prescribes); the time-sheet list on the Worker page has no limit; Position = `worker.role` and Direct Hire / Rental = `agency_flag` are ASSUMPTIONs.
- Plan: files list corrected (the work is in two new classes, `DashboardWorkerService` and `DashboardWorkerRepository`, not in `DashboardService`/`DashboardRepository`); the seed-based test was not written. Main's CI was already red before S2 (`frontend-tests`: one unhandled `TypeError` in `ProjectMasterData`; `api-lint`: the same 6 errors and 1 warning), not touched here.
- Scenarios: 6 in Jira, 6 tests plus 8 extras; 4 new frontend tests. Not checked by the reviewer: Jira, the suites, the extras beyond the first 140 lines of the backend test, a manual persona run, the 390 px layout.

### BPA-142 at 2ba65e7, 2 Dec 2026 (qa-reviewer)
- Code: no wrong-result bug; project scoping, the inclusive range, Rejected left out, the yard LEFT JOIN (no duplicate rows: `UNIQUE (work_location)`), `LineStatus` as a verbatim lift (the Worker page of BPA-141 is unchanged), the five-group security rule, and `DashboardFixture` (only new helpers) were checked and are right. Exactly one BPA130 assertion changed (`BPA130_theTimeSheetsBlockSaysDemoData` inverted and renamed, as the plan's STOP item approved) plus the one stub path string in the shared helper; nothing weakened.
- Important (1, **open, not caused by this slice**, for Ahsan): the `leadership` persona has all five modules in its menu (`navigation.ts` `MODULES_OF`), including Time sheets, Manpower and Man-hours, whose reads are 403 for leadership (BPA-122 allow-list), so leadership sees "Try again" on those pages; it was already so for Manpower and Man-hours after S2 and S3 (before, WireMock answered). Fix is the leadership menu (and the Navigation tests that list it), a separate item.
- Nits: the header comment of `SectionFilters.test.tsx` still says the Yard Supervisor has no source (left: it is a BPA130 test file, comment only); the `TS-` plus 8 characters can in theory repeat between two lines (the row key is the full id); `PhaseEnum.fromValue` would 500 if the V1 phase CHECK were relaxed.
- Plan: files and order match; the build adds the `useMockRead` removal and the UUID-only id shortening (see section 7). Not checked by the reviewer: Jira, any run, the Gherkin wording of scenarios 1 to 3.

### BPA-144 at f50a6be, 3 Dec 2026 (qa-reviewer)
- Code: no important finding. Every trace of the chip machinery is gone (`DemoChip`, the `demo` prop of `SectionPanel`, `KpiTile` and `PagedList`, the `.demo-chip` rule, every caller); the markup lost only the chip line; `SOURCES` is deleted and `mockApiClient.ts`, `MOCK_ENABLED`, the helpers, the two project reads, WireMock, the `/mock` regex and `VITE_DASHBOARD_MOCK` are unchanged; no backend, contract, migration, nginx or WireMock file is in the diff; no BPA130, BPA133 or BPA136 test (and not the `SectionFilters.test.tsx` header comment) changed.
- Fixed after the review: the twelve-persona test (`NoDemoData.test.tsx`) waited only a fixed 300 ms, so a slow stub could give a false green; for `leadership` it now waits until the page has asked for the project read, and the check is case-insensitive (`/demo data/i`); the stale `SOURCES` mention in `dashboardContract.test.ts` and a capital letter in a `ManpowerPage` comment. My first version of the stronger wait also waited for the project read for every persona, which made 11 tests fail (only leadership reads the simulated project data); corrected.
- Open, for Ahsan: the persona table in `NoDemoData.test.tsx` is a copy of `MODULES_OF` (not exported), so it can drift from `navigation.ts`; the eleven non-leadership personas run on a mostly empty stub, so they check the chip is absent on empty or error states; `dashboardService.ts` still throws "The demo data is switched off" when `VITE_DASHBOARD_MOCK` is off (the only visible "demo data" wording, unchanged); a few comments still call the Yard Supervisor or project data "demo data" (not chip claims). The BPA-143 contract cleanup is a separate item (plan section 5).
- Plan: files match. Not checked by the reviewer: any run, Jira (Atlassian not connected).

### BPA-147 at 376b96e, 4 Dec 2026 (qa-reviewer)
- Code: no security finding (ProjectScope on read, send, mark read and on live delivery; leadership refused; text-only rendering). Important (fixed after the review): one scheduler thread shared by the task poll, the heartbeat and the two nightly jobs, and a Camunda client with no timeout (pool 4; 3 s and 15 s). Medium (not fixed, POC): `seq` is assigned at insert, so two simultaneous messages can commit out of order and one can be missed until a reload; four or more tabs make the 3-stream cap loop. Lower findings are listed in plan section 17.1.
- Fixed after the review: contract text for `/chat/people`, `x-groups` on the ten new operations, the data-model note on `chat_read_marker` and `bell_state` (no `id uuid`), the plan's file list.
- Open, for Ahsan, Khitaba and Faraz: the Story is outside the chosen slice and not approved by the Product Owner; about 29 points against 8; BPA-132 overlaps and is parked.
- Plan: closed; section 4 gained the files as built. Not checked by the reviewer: Jira (not connected), any run, a real browser, the 390 px layout.

### BPA-104 at 3446bed, 7 Dec 2026 (qa-reviewer)
- Code: no wrong-result bug found by reading. Checked and right: the BPA-105 compare-and-set (one UPDATE with a guard, audit only on success, a second intake blocks on the row lock and then fails the guard, no leaked claim, Work Packs taken in order), the undo only while the rows read Pending, the other readers of `Assigning` (digital time sheets accept it, the dashboard and portal stage already handle it); the BPA-106 JSON nulls (the tree keeps nulls the app's mapper would drop) and that no field is harmed by nulling (`projectRef` is read-only, a Confirm that omits phases or materials is rejected, not wiped); the BPA-107 filter (POST and exact path only, before the CSRF filter, nothing else changes); the BPA-109 text only. No assertion was weakened: changed tests are preconditions and audit expectations, now stronger.
- Fixed after the review: the `spec.md` shared-contract row (it still said BPA-22 sets Assigning); a deterministic BPA-105 integration test (the audit trail shows the upload wrote both state changes); a Confirm Workpack test for BPA-106; the plan's file list and test names.
- Open, for Ahsan and Faraz: the BPA-105 concurrency test is timing dependent and only forbids the D62 text, so it is not reliably red on the old code (the red run did fail, once); a crash between the commit and the correlate leaves `Assigning` with no sweeper (plan Q1); no test that a task without `omitted-to-null` keeps its values; `LogoutAcceptFilter` matches the exact path (a trailing slash would still be 406, as the controller would not match it either); BPA-106 leaves a rejected partial completion's omitted fields blank on the returned task (API clients only).
- Plan: files and order match, with the departures recorded in the plan. Not checked by the reviewer: Jira (the Atlassian server needed sign-in), any run, the red-first runs.

### BPA-118 PR1 (checkpoints 1 to 3) at 8f29f90, 7 Dec 2026 (qa-reviewer)
- Security: nothing found in the allow-list (GET only, exact set, one-segment Worker pattern, deny by default), the `SecurityConfig` lists, `isLeadershipOnly`, the project reads (`ProjectScope.require` before any read, 403 alike for unknown and unassigned) or the scoped weeks and yard supervisors. Other personas' answers are unchanged.
- Important, fixed after the review (red first): (1) the dashboard's Progress and Summary mixed dates (plan to the range end, earned at the Locked week, actual of the range), so an open week read as "behind plan"; they now read `man-hours` at the last Locked week; (2) "No supervisor" was not last and the heatmap's Name sort did not sort. Fixed after the review (guard test, already green): the scope of the other four reads (`work-pack-hours`, `manpower`, `workers`, `time-sheets`) was only checked for 200.
- Open, for Ahsan, Khitaba and Faraz: the Badge No. enumeration on the Worker page (404 unknown, 403 real Worker outside the scope; BPA-141's rule, now reachable by leadership); utilization's two sides are on different bases (approved hours over Workers with any non-rejected line); the `/mock` proxy is orphaned; Needs attention, Yard Supervisor and Department views, the leadership header and the Work Packs page are not in PR1; the story is about 75 points and was built without the Product Owner's approval.
- Plan: departures recorded in section 11 (CP1, CP2, CP3 and the QA note). Not checked by the reviewer: Jira (Atlassian needed sign-in), any run, the red-first claims.
- Runs: full backend suite 1001 tests, 1 failure (`ChatLiveApiTest` SSE two-second timing, 16 of 16 green alone: a load flake, not touched by this branch); frontend 751 tests, lint, format and build green after the fixes (re-run below).

### BPA-118 PR2 (checkpoints 4 and 5) on f2f7f89 plus the working tree, 7 Dec 2026 (qa-reviewer)
- Security: no scope leak found. Every new query joins to `b.project_ref IN (:projects)`; the services return early on an empty project list; readiness only calls the release check with ids from the scoped Draft query.
- Fixed after the review: the timeline's today marker is clamped to the axis; the "most behind plan" sort no longer subtracts two infinities (NaN).
- Open, for Ahsan, Khitaba and Faraz (not changed, because each is a rule or a prototype wording): (1) the CBS budget in `signals.cbs[]` is the forecast of the whole code, across projects, while actual and earned are the selected projects' only; the cost-variance rule uses actual over earned, so the verdict is not affected, but the drawer's budget column does not match the others and shows a figure that is partly other projects'. (2) Required counts In Progress Work Packs and Released ones starting next week, Available counts the crew of every Released and In Progress Work Pack: a Released Work Pack that started earlier adds crew and no demand, so the headcount gap can be understated (ASSUMPTION, plan Q3). (3) The prototype lines "approvers reminded" and "1 time sheets were returned" are copied as they are: nothing sends a reminder, and the plurals are wrong for 1 (prototype wording is not changed). (4) "Time sheets returned" counts Returned lines; `returnedTimes` counts the Work Pack's Returned submissions across all dates, so "returned twice" is an ASSUMPTION. (5) Cost variance is actual over earned, not the prototype's forecast over budget (ASSUMPTION, Q7).
- Test order: `DemoSeedTest.BPA118_leadershipDemoSeedGivesNextWeekACrewByPrototypePosition` and the seven `LeadershipWidgets` component tests were written after the code, so they were not shown failing first (plan section 12); the reviewer asks for explicit acceptance in the PR.
- Not committed: the untracked `.postman/` and `postman/` tooling folders.
- Not checked by the reviewer: Jira, any run, the CP5 frontend tests for vacuous passes.

### BPA-118 PR3 (checkpoints 6 to 8) at 90a531f, 8 Dec 2026 (qa-reviewer)
- Security: project scope holds in every project-page query (`projectScope.require` runs first; each query joins to `b.project_ref = :p`; lists are filled only for a live project). No cross-project row found, except the CBS forecast below.
- Fixed after the review (red first): (1) the export with no project selected sent no `project` parameter and so exported ALL the user's projects under a "0 projects" name: the downloads are now disabled with "Select at least one project to download a report"; (2) a text cell starting with `=`, `+`, `-`, `@`, a tab or a return is made plain text in the CSV (a number or a string that is only a number is left as it is), and `\r` is quoted; (3) "Done" on an untouched Filters drawer no longer resets a hand-picked project selection; (4) the CBS list is one row per code over the project's own activities (budget, earned and actual summed, activities named), not one row per activity repeating the whole code forecast; (5) the scope test now seeds PRJ-142 with a shared CBS code, a shared Worker, a line, a plan week, progress and an assignment, and asserts on all nine lists; a non-live project is tested to have no lists.
- Open, for Ahsan, Khitaba and Faraz (not changed; each is a rule, a data decision or prototype wording): (a) `cbs_forecast` has no project column, so the CBS forecast is the code's whole forecast and can include other projects' work when a code is shared (ASSUMPTION, Q7); (b) per-Worker data (badge, name, position, department, and the crew of a Work Pack with estimated hours) now reaches the `leadership` persona on the project page: a data-exposure decision of the Build Lead, not approved by the Product Owner; (c) "Material Traceability report" and "Monthly Manhour Trend Report (by CBS)" download the same columns as other reports (the prototype shares four shapes), so their names promise content they do not hold: the PR says so, no button is hidden; (d) the Project report mixes the project list's figures (which ignore the export dates) with the actual hours of the export's range; (e) a Work Pack's estimate counts all its phases whatever its status, the activity and facility estimates count Released, In Progress and Completed only, so a Draft shows in the Work Packs list but not in the totals; (f) a week with no stored earned hours for the project is not in the weekly list or the history; the plan is cumulative while the actual is the week's; (g) a project with no Facility Type cannot be picked back by a Facility Type filter (no "Not set" option); option counts ignore the other group's picks.
- Test order: the component tests were red first for the export and the filters; the project-page backend tests were red first (six of seven), and the scope test passed vacuously until the lists existed (now strengthened).
- Not checked by the reviewer: Jira, any run, Jackson's handling of an absent `crew`.

## BPA-145, qa-reviewer (9 Dec 2026): persona access for the eleven non-leadership personas
- No leadership cell changed; every `x-groups` list added (36 reads) matches `SecurityConfig` / `LeadershipScopeFilter` (cited file:line by the reviewer).
- **Important, fixed red first:** the Work Pack detail trail and "Back to Work Packs" linked to `/workpacks`, now guarded, for supervisor, timekeeper, production-supervisor and cost-controller; the first crumb is plain text for them (`BPA145_theWorkPackTrailHasNoDeadLinkToTheList_<persona>`). My first version of that test passed on an empty page (stub answered `[]` for the detail); fixed.
- Minor, fixed: ui-screen-map numbering and the stale "open to every persona" sentence; stale comment in `PortalAccessMatrixTest`; plan section 5 marked green.
- Open: BPA-145 is Backlog, not Ready; D1 widens a read the BPA-15 story restricts to the Supervisor, and the persona lists are an ASSUMPTION (Q19); Khitaba and Faraz have not confirmed. The Jira comment on the leadership contradiction is proposed, not posted.
- Existing tests changed: `BPA72_anyPersonaReadsWithoutActions`, `BPA15_otherRolesCannotReadTimesheets` (now timekeeper; new `BPA145_theProductionTeamReadsTheTimesheetsOfAWorkPack`).
- Not run by the reviewer: tests (the author ran them: full frontend 885 passed, 2 CreateWorkPack load flakes that pass alone; backend `PortalAccessMatrixTest`, `DigitalTimesheetApiTest`, `LeadershipPersonaApiTest`, `BookHoursApiTest` green; no full backend run).

## BPA-148, qa-reviewer (9 Dec 2026) at 294ecfa: the prototype's 120-project dataset
- Test profile unaffected (`db/demo-prototype` only in the `local | showcase` block; V13 is indexes only and `FlywayBaselineTest` lists it). Key ranges clear (`WP-8xxxxx`, `E10000+`, fake keys 7e12 to 8e12); `created_by` = `seed-demo120`; SOR labels and ASSUMPTIONs kept in the matrix and the demo doc.
- Fixed after the review: plan section 7 clock (23 Nov), 14 h cap wording, `PersonaSyncConfig` named, README removed from the plan (not needed), demo doc weeks and the 19/23 Nov clock note.
- Open, for Ahsan: Jira scenario 2 says the QA clock on 19 Nov and scenario 1 says 72 live; the real figures are 23 Nov (no hours can be booked on 19 Nov) and 74 live. A comment on BPA-148 is drafted but not posted (needs Ahsan's yes). Story is Backlog, DoR not met; built on the Build Lead's decision.
- Not checked by the reviewer: any run, the generated SQL line by line. The author ran 35 targeted tests green (11 BPA-148, `FlywayBaselineTest`, `DemoSeedTest`, `UserProjectApiTest`, `PersonaSyncTest`, `Bpa48MigrationTest` earlier); the full backend suite is Ahsan's run.
- Tests changed on purpose: `FlywayBaselineTest` (V13 in the list); `PrototypeDatasetApiTest` persona lists follow the SecurityConfig groups.
