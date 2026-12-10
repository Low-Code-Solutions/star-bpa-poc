import { isoWeek } from './progress';

/**
 * The nine "Needs attention" rules of the Leadership dashboard (BPA-118; docs/ui-prototype/02-Leadership-dashboard.html). Pure. EVERY threshold is an ASSUMPTION of the prototype (no Jira or FRD source):
 * hours waiting MORE than 48 h; behind plan = earned more than 3% below plan; cost variance = actual over earned above 15% on a CBS line with more than 50 h earned; the rest are counts.
 * The server holds no threshold (plan section 12). Open revision notices has no source (Q4) and is always zero.
 */
export const WAIT_LIMIT_HOURS = 48;
export const BEHIND_PLAN_PERCENT = 3;
export const COST_VARIANCE_PERCENT = 15;
export const COST_MIN_EARNED_HOURS = 50;

export type AttentionInput = {
  projects: { projectRef: string; name: string; estimatedHours?: number; earnedPct?: number; deltaHours?: number }[];
  sheets: {
    id: string;
    workpackNumber: string;
    workDate: string;
    hours: number;
    phase: string;
    status: string;
    waitingHours?: number;
    returnedTimes?: number;
  }[];
  cbs: { cbsCode: string; budgetHours: number; actualHours: number; earnedHours: number }[];
  gaps: { position: string; gap: number; gapLabel: string }[];
  /** The ISO week of the last Locked week, for the "Week n %" column of the retractions panel. */
  lastWeek?: number;
  signals: {
    retractionsWaiting: number;
    fmsRowsNotRead: number;
    retractions?: { workpackNumber: string; projectRef: string; previousPct?: number; reportedPct?: number }[];
    fmsRowsNotReadList?: { workpackNumber: string; projectRef: string; outcome: string }[];
    reopenedWeeks: { weekEnding: string; reopenedBy: string; reopenedAt: string; reason: string }[];
    cbs: unknown[];
  };
};

export type Drawer = { title: string; rule: string; head: string[]; rows: string[][]; links?: (string | null)[] };
export type AttentionGroup = 'Delivery' | 'Approvals waiting' | 'Data and documents';
export type AttentionItem = {
  label: string;
  count: number;
  severe: boolean;
  group: AttentionGroup;
  dept: string;
  sev: string;
  detail: string;
  drawer: Drawer;
};

const fmt = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n));
const more = (n: number) => (n > 1 ? ` · +${fmt(n - 1)} more` : '');

export function needsAttention(input: AttentionInput): AttentionItem[] {
  const { signals } = input;

  const behind = input.projects
    .flatMap((p) => {
      if (p.estimatedHours === undefined || p.earnedPct === undefined || p.deltaHours === undefined) {
        return [];
      }
      const earned = (p.earnedPct / 100) * p.estimatedHours;
      const plan = earned - p.deltaHours;
      const pct = plan > 0 ? Math.round((p.deltaHours / plan) * 1000) / 10 : 0;
      return pct < -BEHIND_PLAN_PERCENT ? [{ p, earned, plan, delta: Math.round(p.deltaHours) }] : [];
    })
    .sort((a, b) => a.delta - b.delta);

  const waiting = input.sheets
    .filter((s) => s.waitingHours !== undefined && s.waitingHours > WAIT_LIMIT_HOURS)
    .sort((a, b) => (b.waitingHours ?? 0) - (a.waitingHours ?? 0));
  const returned = input.sheets.filter((s) => s.status === 'Returned');
  const twice = returned.filter((s) => (s.returnedTimes ?? 0) > 1).length;
  const cost = input.cbs
    .filter((c) => c.earnedHours > COST_MIN_EARNED_HOURS && c.actualHours * 100 > c.earnedHours * (100 + COST_VARIANCE_PERCENT))
    .sort((a, b) => b.actualHours / b.earnedHours - a.actualHours / a.earnedHours);
  const short = input.gaps.filter((g) => g.gap < 0);
  const reopened = signals.reopenedWeeks;
  const retractions = signals.retractions ?? [];
  const notRead = signals.fmsRowsNotReadList ?? [];
  const pct = (n?: number) => (n === undefined || n === null ? '-' : `${fmt(n)}%`);

  const sheetRow = (s: AttentionInput['sheets'][number]) => [
    s.workpackNumber,
    s.workDate,
    s.status.replace('With ', ''),
    `${s.hours} h`,
    s.waitingHours !== undefined ? `${s.waitingHours} h` : '-',
  ];
  const sheetHead = ['Work Pack', 'Work date', 'Stage', 'Hours', 'Waiting'];

  return [
    {
      label: 'Projects behind plan',
      count: behind.length,
      severe: true,
      group: 'Delivery',
      dept: 'PPC',
      sev: 'Behind plan',
      detail: behind.length
        ? `${behind[0].p.name} furthest behind (${fmt(behind[0].delta)} h)${more(behind.length)}`
        : 'All selected projects on plan',
      drawer: {
        title: 'Projects behind plan',
        rule: 'Behind plan = earned man-hours more than 3% below baseline plan man-hours at the latest locked week.',
        head: ['Project', 'Earned h', 'Plan h', 'Δ h'],
        rows: behind.map((b) => [b.p.name, fmt(b.earned), fmt(b.plan), fmt(b.delta)]),
        links: behind.map((b) => `/projects/${b.p.projectRef}`),
      },
    },
    {
      label: 'Hours waiting over 48 h',
      count: waiting.length,
      severe: true,
      group: 'Approvals waiting',
      dept: 'Production',
      sev: 'Hours waiting over 48 h',
      detail: waiting.length
        ? `Longest at ${waiting[0].status.replace('With ', '')} · ${waiting[0].waitingHours} h`
        : 'No hours waiting over 48 h',
      drawer: {
        title: 'Hours waiting more than 48 hours for a decision',
        rule: 'Hours sent for a decision wait more than 48 hours at Timekeeper, Production Supervisor or PPC Team.',
        head: sheetHead,
        rows: waiting.map(sheetRow),
        links: waiting.map((w) => `/workpacks/${w.workpackNumber}`),
      },
    },
    {
      label: 'Time sheets returned',
      count: returned.length,
      severe: true,
      group: 'Data and documents',
      dept: 'Production',
      sev: 'Time sheets returned',
      detail: returned.length ? `${fmt(twice)} returned twice` : 'No returned time sheets',
      drawer: {
        title: 'Returned Production Time Sheets',
        rule: 'Sent back for correction by Timekeeper, Production Supervisor or PPC Team and not yet resubmitted.',
        head: ['Work Pack', 'Work date', 'Hours', 'Times returned'],
        rows: returned.map((s) => [s.workpackNumber, s.workDate, `${s.hours} h`, String(s.returnedTimes ?? 1)]),
        links: returned.map((r) => `/workpacks/${r.workpackNumber}`),
      },
    },
    {
      label: 'Cost variance > 15%',
      count: cost.length,
      severe: false,
      group: 'Delivery',
      dept: 'PCON',
      sev: 'Cost variance > 15%',
      detail: cost.length
        ? `CBS ${cost[0].cbsCode} +${Math.round((cost[0].actualHours / cost[0].earnedHours - 1) * 100)}%${more(cost.length)}`
        : 'No CBS line above 15%',
      drawer: {
        title: 'Cost variance above 15% (man-hours, by CBS)',
        rule: 'Actual hours above earned hours of the CBS line by more than 15%; a line with 50 h earned or less is skipped.',
        head: ['CBS', 'Budget h', 'Earned h', 'Actual h', 'Over earned'],
        rows: cost.map((c) => [
          c.cbsCode,
          fmt(c.budgetHours),
          fmt(c.earnedHours),
          fmt(c.actualHours),
          `+${Math.round((c.actualHours / c.earnedHours - 1) * 100)}%`,
        ]),
      },
    },
    {
      label: 'Headcount gap next week',
      count: short.length,
      severe: false,
      group: 'Delivery',
      dept: 'Production',
      sev: 'Headcount gap next week',
      detail: short.length
        ? `${short[0].position} ${short[0].gapLabel}${short.length > 1 ? ` · +${short.length - 1} more Positions` : ''}`
        : 'Enough people for next week',
      drawer: {
        title: 'Headcount gap next week (Required vs Available)',
        rule: 'Required = estimated hours of each Work Pack’s current phase per week ÷ 60 h per worker; Available = crew members not on approved leave.',
        head: ['Position', 'Gap'],
        rows: short.map((g) => [g.position, g.gapLabel]),
      },
    },
    {
      label: 'Open revision notices',
      count: 0,
      severe: false,
      group: 'Data and documents',
      dept: 'Engineering',
      sev: 'Revision notices open',
      detail: 'No open revision notices',
      drawer: {
        title: 'Open revision notices',
        rule: 'Work Packs whose drawing has a revision notice not yet closed. No source says when a notice is closed, so none is counted.',
        head: ['Work Pack'],
        rows: [],
      },
    },
    {
      label: 'Progress retractions waiting',
      count: signals.retractionsWaiting,
      severe: false,
      group: 'Approvals waiting',
      dept: 'Project Management',
      sev: 'Progress retractions waiting',
      detail: signals.retractionsWaiting
        ? `${fmt(signals.retractionsWaiting)} waiting for the Project Manager`
        : 'No retractions waiting',
      drawer: {
        title: 'Progress retractions waiting for the Project Manager',
        rule: 'Progress below last week needs a retraction approved by the Project Manager.',
        head: ['Work Pack', 'Project', `Week ${input.lastWeek ?? ''} %`.replace('  ', ' '), 'Reported %'],
        rows: retractions.map((t) => [t.workpackNumber, t.projectRef, pct(t.previousPct), pct(t.reportedPct)]),
        links: retractions.map((t) => `/workpacks/${t.workpackNumber}`),
      },
    },
    {
      label: 'Locked weeks reopened',
      count: reopened.length,
      severe: false,
      group: 'Approvals waiting',
      dept: 'Project Management',
      sev: 'Locked weeks reopened',
      detail: reopened.length
        ? `Week ${isoWeek(reopened[0].weekEnding)} · reopened${more(reopened.length)}`
        : 'No reopened weeks',
      drawer: {
        title: 'Locked weeks reopened',
        rule: 'A Project Manager reopened a locked week with a documented justification. The week goes back to approval and locks again.',
        head: ['Week', 'Reopened by', 'Justification', 'Reopened at'],
        rows: reopened.map((r) => [`Week ${isoWeek(r.weekEnding)}`, r.reopenedBy, r.reason, r.reopenedAt.slice(0, 10)]),
      },
    },
    {
      label: 'FMS report rows not read',
      count: signals.fmsRowsNotRead,
      severe: false,
      group: 'Data and documents',
      dept: 'PPC',
      sev: 'FMS report rows not read',
      detail: signals.fmsRowsNotRead ? `${fmt(signals.fmsRowsNotRead)} rows not read` : 'All report rows read',
      drawer: {
        title: 'FMS completion report rows not read',
        rule: 'Rows of the weekly FMS completion report that could not be read; their completion % does not reach approval.',
        head: ['Project', 'Work Pack', 'Outcome'],
        rows: notRead.map((t) => [t.projectRef, t.workpackNumber, t.outcome === 'Read' ? 'Read' : 'Not read']),
        links: notRead.map((t) => `/workpacks/${t.workpackNumber}`),
      },
    },
  ];
}
