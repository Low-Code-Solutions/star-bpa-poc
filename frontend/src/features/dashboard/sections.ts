import { PERSONAS } from '@/utils/personas';

/** The nine sections of the persona dashboard, in the order of U-D84 (Jira BPA-127; docs/ui-prototype/03-Personas-all.html). */
export const SECTION_TITLES = [
  'Summary',
  'Needs attention',
  'Where is work waiting?',
  'Progress to date',
  'Projects & Work Packs',
  'Tasks pending',
  'Man-hours and progress',
  'Man-hours by phase',
  'Manpower',
] as const;

export type SectionNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/**
 * BPA-148 (Ahsan, 10 Dec 2026): section 6 Tasks pending is the Tasks pending page (/tasks-pending), also not on the Dashboard. And the three sections 7 Man-hours and progress, 8 Man-hours by phase and 9 Manpower are no longer on the Dashboard of any persona: they are the Man-hours and Manpower pages (menu), which every persona that had them still has.
 * The numbers stay so the section components and their ids do not change.
 */
/** The sections of each role (U-D86, Jira BPA-127: "LCS proposal, approved 27 Nov 2026"; the template's VIS map agrees). Sections 1 and 2 are always shown. */
const SECTIONS_OF: Record<string, SectionNumber[]> = {
  'time-method-analyst': [1, 2, 3, 4, 5],
  'project-engineer': [1, 2, 3, 4, 5],
  'production-planner': [1, 2, 3, 4, 5],
  'production-team': [1, 2, 3, 4, 5],
  'workpack-owner': [1, 2, 3, 4, 5],
  supervisor: [1, 2, 3],
  timekeeper: [1, 2, 3],
  'production-supervisor': [1, 2, 3, 4],
  'ppc-team': [1, 2, 3, 4, 5],
  'project-manager': [1, 2, 3, 4, 5],
  'cost-controller': [1, 2, 4],
  // BPA-118 (Build Lead, 7 Dec 2026): the Leadership dashboard has every section of docs/ui-prototype/02-Leadership-dashboard.html, in the prototype's order (the same nine)
  leadership: [1, 2, 3, 4, 5],
};

/** The persona group of a session: the first group that has a dashboard layout. */
export function personaGroup(groups: string[]): string | undefined {
  return groups.find((g) => SECTIONS_OF[g]);
}

/** The ordered section numbers a session sees; a user in no known group gets Summary and Needs attention only. */
export function sectionsFor(groups: string[]): SectionNumber[] {
  const g = personaGroup(groups);
  return g ? SECTIONS_OF[g] : [1, 2];
}

/** The one-line sentence under "Summary" (the template's persona value; ASSUMPTION: no source names it, docs/ui-screen-map.md Q7). */
export const SUMMARY_SENTENCE: Record<string, string> = {
  'time-method-analyst': 'Work Packs are confirmed only when materials and drawings are ready, so released work can start.',
  'project-engineer': 'Release sign-off happens on approved drawings, so the shop builds the right revision.',
  'production-planner': 'Released Work Packs get dates quickly, so crews are planned ahead.',
  'production-team': 'Workers are assigned from one validated file, so time sheets are ready on day one.',
  'workpack-owner': 'Drawing revisions reach you the same day, so work follows the current revision.',
  supervisor: 'Hours are booked by phase with checks at entry, so fewer time sheets come back.',
  timekeeper: 'Hours are checked within 48 h, so approved actuals reach PPC every week.',
  'production-supervisor': 'Hours are approved within 48 h, so approved actuals reach PPC every week.',
  'ppc-team': 'Final hours and completion % are approved weekly, so earned and actual man-hours are current.',
  'project-manager': 'Weekly progress is approved before it locks, so reported progress is final.',
  'cost-controller': 'CBS overruns surface weekly from approved hours, not at month-end.',
};

/** The display name of a group on a role card ("Time & Method Analyst"). */
export const roleName = (group: string) => PERSONAS[group]?.name ?? group;

/**
 * The default date range: the open week of the business date, Friday to Thursday (the week ends on a Thursday, progress_period.week_ending; Jira's example 13 to 19 Nov 2026).
 * ASSUMPTION: no story names the default range.
 */
export function openWeek(today: string): { from: string; to: string } {
  const [y, m, d] = today.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const back = (date.getUTCDay() + 2) % 7; // days since the Friday on or before today
  const from = new Date(date.getTime() - back * 86_400_000);
  const to = new Date(from.getTime() + 6 * 86_400_000);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
