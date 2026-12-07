import { showDate } from '@/utils/dates';

/**
 * The eleven reports of the Leadership "Download a report" drawer (BPA-118 checkpoint 6; docs/ui-prototype/02-Leadership-dashboard.html). Like the prototype, the eleven names share four table shapes, so
 * several reports download the same columns. Pure: the drawer only fetches rows and saves the file.
 * ASSUMPTION (departure from the prototype): the reads carry no Discipline, Activity or CBS-per-Work-Pack, so the Work Pack shape lists Phases and Status, and the "Discipline" shape groups by Phase.
 */
export type Shape = 'project' | 'workpack' | 'phase' | 'cbs';
export type ReportDef = { group: string; name: string; shape: Shape };

export const REPORTS: ReportDef[] = [
  { group: 'Projects', name: 'Project report', shape: 'project' },
  { group: 'PPC', name: 'Manhour report', shape: 'project' },
  { group: 'PPC', name: 'Workpack Report', shape: 'workpack' },
  { group: 'PPC', name: 'Material Traceability report', shape: 'workpack' },
  { group: 'PMS', name: 'Earned %', shape: 'project' },
  { group: 'PMS', name: 'Earned Man-hours', shape: 'project' },
  { group: 'PMS', name: 'Weekly Progress Summary Report', shape: 'project' },
  { group: 'PMS', name: 'Discipline-wise Weekly Report', shape: 'phase' },
  { group: 'CCR', name: 'Cost Control Report (man-hours)', shape: 'project' },
  { group: 'CCR', name: 'CCR Actual Manhour Report (CBS-Activity)', shape: 'cbs' },
  { group: 'CCR', name: 'Monthly Manhour Trend Report (by CBS)', shape: 'cbs' },
];

export type ReportInput = {
  projects: {
    projectRef: string;
    name: string;
    stage: string;
    health: string;
    live: boolean;
    workpacks?: number;
    estimatedHours?: number;
    earnedPct?: number;
    deltaHours?: number;
  }[];
  workPacks: {
    workpackNumber: string;
    projectRef: string;
    phases: string[];
    estimatedHours: number;
    earnedHours: number;
    actualHours: number;
    status?: string;
  }[];
  phases: { phase: string; estimatedHours: number; actualHours?: number }[];
  cbs: { cbsCode: string; budgetHours: number; actualHours: number; earnedHours: number }[];
};

export type Table = { head: string[]; rows: string[][] };
const n = (v: number | undefined) => (v === undefined ? '' : String(v));

export function buildReport(shape: Shape, input: ReportInput): Table {
  if (shape === 'workpack') {
    return {
      head: ['Work Pack', 'Project', 'Phases', 'Status', 'Estimated h', 'Earned h', 'Actual h in period'],
      rows: input.workPacks.map((w) => [
        w.workpackNumber,
        w.projectRef,
        w.phases.join(', '),
        w.status ?? '',
        n(w.estimatedHours),
        n(w.earnedHours),
        n(w.actualHours),
      ]),
    };
  }
  if (shape === 'phase') {
    return {
      head: ['Discipline (phase)', 'Estimated h', 'Actual h in period'],
      rows: input.phases.map((p) => [p.phase, n(p.estimatedHours), n(p.actualHours)]),
    };
  }
  if (shape === 'cbs') {
    return {
      head: ['CBS', 'Budget h', 'Earned h', 'Actual h'],
      rows: input.cbs.map((c) => [c.cbsCode, n(c.budgetHours), n(c.earnedHours), n(c.actualHours)]),
    };
  }
  const actual = (ref: string) => input.workPacks.filter((w) => w.projectRef === ref).reduce((sum, w) => sum + w.actualHours, 0);
  return {
    head: ['Project', 'Name', 'Stage', 'Work Packs', 'Estimated h', 'Earned %', 'Ahead or behind plan h', 'Actual h in period'],
    rows: input.projects
      .filter((p) => p.live)
      .map((p) => [
        p.projectRef,
        p.name,
        p.stage,
        n(p.workpacks),
        n(p.estimatedHours),
        n(p.earnedPct),
        n(p.deltaHours),
        n(actual(p.projectRef)),
      ]),
  };
}

/** "13-Nov-2026" like the prototype's file names. */
const fileDate = (iso: string) => showDate(iso).replace(/ /g, '-');

export function exportFileName(report: string, scope: string, from: string, to: string): string {
  return `${report} – ${scope} – ${fileDate(from)} to ${fileDate(to)}`;
}

export function scopeLabel(selected: number, total: number): string {
  if (selected === total) return 'All projects';
  return `${selected} ${selected === 1 ? 'project' : 'projects'}`;
}

export function exportDatesError(from: string, to: string): string | undefined {
  return to < from ? 'To date must not be before From date' : undefined;
}
