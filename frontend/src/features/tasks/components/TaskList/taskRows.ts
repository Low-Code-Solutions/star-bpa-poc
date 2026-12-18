import { showDate, showInstantDate } from '@/utils/dates';

/** The hours after which an open task counts as waiting too long (the page header counts them: "<n> waiting more than 48 h"). */
const WAITING_LIMIT_HOURS = 48;
/** ASSUMPTION (Ahsan, 16 Dec 2026; no STAR document names it): from this many hours the Waiting figure turns amber, before the 48 h limit turns it red. */
const WAITING_SOON_HOURS = 24;

/** The colour step of the Waiting figure: green up to 24 h, amber up to 48 h, red above 48 h; none for a row that has no hours (a Work Pack waiting for a file). */
export type WaitingLevel = 'ok' | 'soon' | 'late' | 'none';

/** One row of My tasks as the screen filters, searches and exports it (BPA-148, 16 Dec 2026): a Camunda task, or a Work Pack that waits for an assignment file (Production Team). */
export type TaskRow = {
  key: string;
  kind: 'task' | 'file';
  name: string;
  /** the Work Pack number, or "–" for a task that has none (the weekly tasks) */
  reference: string;
  details: string;
  /** a second line under the name (the Work Pack waiting for a file says what to do) */
  hint?: string;
  /** the project of the Work Pack, "" when the row has none */
  project: string;
  projectName: string;
  /** the day the row is dated by, yyyy-mm-dd (Asia/Riyadh): the creation of a task, the planned start of a Work Pack waiting for its file */
  when: string;
  waiting: string;
  late: boolean;
  level: WaitingLevel;
};

/** What the Work Pack list tells about a Work Pack: its project and the D365 references shown in the Details column. */
export type WorkPackFacts = { projectRef: string; projectName?: string | null; activityRef: string; drawingRef: string };

const RIYADH_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Riyadh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The Asia/Riyadh calendar day (yyyy-mm-dd) of an instant; "" when it is not a date. */
export function riyadhDay(instant: string): string {
  const t = Date.parse(instant);
  return Number.isNaN(t) ? '' : RIYADH_DAY.format(new Date(t));
}

export function hoursWaiting(creationDate: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(creationDate)) / 3_600_000));
}

export function waitingLevel(creationDate: string, now: number = Date.now()): WaitingLevel {
  const h = hoursWaiting(creationDate, now);
  return h > WAITING_LIMIT_HOURS ? 'late' : h > WAITING_SOON_HOURS ? 'soon' : 'ok';
}

export function isWaitingTooLong(creationDate: string, now: number = Date.now()): boolean {
  return hoursWaiting(creationDate, now) > WAITING_LIMIT_HOURS;
}

/** "PRJ-139 Deck module · A-2301 · DWG-118": the project (with its name when the list gives one), the Activity and the Drawing of the Work Pack. */
export function workPackDetails(facts: WorkPackFacts | undefined, fallback: string): string {
  if (!facts) return fallback;
  const project = facts.projectName ? `${facts.projectRef} ${facts.projectName}` : facts.projectRef;
  return [project, facts.activityRef, facts.drawingRef].filter(Boolean).join(' · ');
}

export function taskRow(
  t: { key: string; name: string; workpackNumber?: string | null; weekEnding?: string | null; creationDate: string },
  name: string,
  facts: WorkPackFacts | undefined,
  now: number = Date.now(),
): TaskRow {
  return {
    key: t.key,
    kind: 'task',
    name,
    // the weekly tasks (Send hours to FMS, Upload completion report, ...) have no Work Pack: the week they belong to is their reference
    reference: t.workpackNumber ?? (t.weekEnding ? `Week ending ${showDate(t.weekEnding)}` : '–'),
    details: workPackDetails(facts, `Created ${showInstantDate(t.creationDate)}`),
    project: facts?.projectRef ?? '',
    projectName: facts?.projectName ?? '',
    when: riyadhDay(t.creationDate),
    waiting: `${hoursWaiting(t.creationDate, now)} h`,
    late: isWaitingTooLong(t.creationDate, now),
    level: waitingLevel(t.creationDate, now),
  };
}

export function fileRow(
  f: { workpackNumber: string; plannedStartDate: string; overdue: boolean },
  facts: WorkPackFacts | undefined,
): TaskRow {
  return {
    key: `file-${f.workpackNumber}`,
    kind: 'file',
    name: 'Submit Worker assignment',
    reference: f.workpackNumber,
    details: facts ? workPackDetails(facts, '') : `Planned start ${showDate(f.plannedStartDate)}`,
    hint: `Upload the Worker assignment file for ${f.workpackNumber}; planned start ${showDate(f.plannedStartDate)}`,
    project: facts?.projectRef ?? '',
    projectName: facts?.projectName ?? '',
    when: f.plannedStartDate,
    waiting: f.overdue ? 'Overdue' : 'Waiting for file',
    late: f.overdue,
    level: f.overdue ? 'late' : 'none',
  };
}

/** The row's text for the search box: every column plus the project name. */
export function matchesSearch(row: TaskRow, q: string): boolean {
  return (
    !q ||
    [row.name, row.reference, row.details, row.project, row.projectName, row.waiting].some((c) => c.toLowerCase().includes(q))
  );
}

export function inDateRange(row: TaskRow, range: { from: string; to: string } | null): boolean {
  return !range || !row.when || (row.when >= range.from && row.when <= range.to);
}
