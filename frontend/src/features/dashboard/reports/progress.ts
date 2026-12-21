/**
 * The rules of the Leadership "Progress to date", its Production Resource Utilization and the Summary sentence (BPA-118 checkpoint 3; docs/ui-prototype/02-Leadership-dashboard.html).
 * Pure functions: the screen only draws what they return. EVERY rule here is an ASSUMPTION taken from the prototype (no Jira or FRD source names it); each constant is one line, so the
 * Product Owner can change it in one place.
 */

/** ASSUMPTION (prototype): a Worker is available 10 h a day, 6 days a week. */
export const HOURS_PER_WORKER_WEEK = 60;

const DAY = 86_400_000;
const utc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** The ISO week number of a date (plan question 5: the week ending is a Thursday, so the Thursday's ISO week names the week; 19 Nov 2026 is Week 47). */
export function isoWeek(iso: string): number {
  const date = new Date(utc(iso));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day); // the Thursday of this ISO week
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / DAY + 1) / 7);
}

export type ProgressInput = { estimated: number; plan?: number; earned?: number; actual?: number };

export type ProgressFigures = {
  /** Earned as a whole percentage of the estimate. */
  earnedPct?: number;
  /** Points of the estimate that earned is behind plan, rounded; 0 when on or ahead. */
  behindPoints: number;
  hoursToRecover: number;
  /** "On or ahead of plan" or "<n> point(s) behind plan · <h> h to recover"; absent when it cannot be stated (no estimate, no locked week, no plan). */
  verdict?: string;
  /** Actual against earned, in percent, rounded (+ above). */
  actualVsEarnedPct?: number;
  /** The three bars, each as a percentage of the estimate, capped at 100. */
  bars: { earned: number; plan: number; actual: number };
};

export function progressFigures({ estimated, plan, earned, actual }: ProgressInput): ProgressFigures {
  const pct = (v?: number) => (estimated > 0 && v !== undefined ? Math.min(100, (v / estimated) * 100) : 0);
  const bars = { earned: pct(earned), plan: pct(plan), actual: pct(actual) };
  if (estimated <= 0 || earned === undefined || plan === undefined) {
    return { behindPoints: 0, hoursToRecover: 0, bars };
  }
  const behindPoints = Math.max(0, Math.round(((plan - earned) / estimated) * 100));
  const hoursToRecover = Math.round(plan - earned);
  const verdict =
    behindPoints > 0
      ? `${behindPoints} ${behindPoints === 1 ? 'point' : 'points'} behind plan · ${hoursToRecover} h to recover`
      : 'On or ahead of plan';
  return {
    earnedPct: Math.round((earned / estimated) * 100),
    behindPoints,
    hoursToRecover: Math.max(0, hoursToRecover),
    verdict,
    actualVsEarnedPct: earned > 0 && actual !== undefined ? Math.round(((actual - earned) / earned) * 100) : undefined,
    bars,
  };
}

/**
 * BPA-148 (Ahsan, 21 Dec 2026): the utilization ring reads the selected dates only when they hold approved hours AND do not lie wholly after the last Locked week. A range that starts after the last Locked
 * week is an open week: it holds a few days of approved hours at most, which over a whole week's capacity read as 0 %, so the last Locked week is shown instead (the basis line says which).
 */
export function utilizationUsesSelectedDates(approvedHours: number, from: string, lastWeekEnding?: string): boolean {
  return approvedHours > 0 && !(lastWeekEnding !== undefined && from > lastWeekEnding);
}

/** Approved hours over the capacity of the Workers who booked hours: workers x 60 h x weeks (a part week counts as a whole one). Whole percent capped at 100; absent with no Workers. */
export function utilization({
  approvedHours,
  workers,
  from,
  to,
}: {
  approvedHours: number;
  workers: number;
  from: string;
  to: string;
}): number | undefined {
  if (workers <= 0) {
    return undefined;
  }
  const days = Math.round((utc(to) - utc(from)) / DAY) + 1;
  const weeks = Math.max(1, Math.ceil(days / 7));
  return Math.min(100, Math.round((approvedHours / (workers * HOURS_PER_WORKER_WEEK * weeks)) * 100));
}

/**
 * The Summary of the prototype's three sentences (BPA-118): the progress sentence (with the project's name when one is selected and the two projects furthest behind when several are), then the
 * returned time sheets of the selected dates, then the hours that have waited over 48 h. A part with no figure is left out. Absent figures give the "no week" sentence.
 */
export function leadershipSummary({
  week,
  behindPoints,
  actualVsEarnedPct,
  projectName,
  furthestBehind,
  returned,
  waiting,
}: {
  week?: number;
  behindPoints?: number;
  actualVsEarnedPct?: number;
  projectName?: string;
  furthestBehind?: string[];
  returned?: number;
  waiting?: { count: number; longestStage?: string };
}): string {
  const times =
    (returned === undefined
      ? ''
      : ` In the selected dates, ${returned > 0 ? `${returned} time sheets were returned` : 'no time sheets were returned'}.`) +
    (waiting === undefined
      ? ''
      : ` Right now, ${
          waiting.count > 0
            ? `${waiting.count} hour packages have waited over 48 h${waiting.longestStage ? `, longest with the ${waiting.longestStage}` : ''}`
            : 'no hours have waited over 48 h'
        }.`);
  if (week === undefined || behindPoints === undefined) {
    return 'No week is locked yet, so earned man-hours are not stated.' + times;
  }
  const plan =
    behindPoints > 0 ? `${behindPoints} ${behindPoints === 1 ? 'point' : 'points'} behind the P6 plan` : 'on or ahead of plan';
  const furthest =
    furthestBehind && furthestBehind.length > 0 && !projectName ? `, furthest behind ${furthestBehind.join(' and ')}` : '';
  const over =
    actualVsEarnedPct === undefined
      ? ''
      : `; actual hours are ${Math.abs(actualVsEarnedPct)}% ${actualVsEarnedPct >= 0 ? 'above' : 'below'} earned`;
  return `${projectName ? `${projectName}, up to Week ` : 'Up to Week '}${week}: earned man-hours are ${plan}${furthest}${over}.${times}`;
}
