import { isoWeek } from './progress';

/** The figures of the Leadership Time sheets page (docs/ui-prototype/02-Leadership-dashboard.html, "Production Time Sheet"): hours and time sheets by status for each Project, Facility Type or Yard Supervisor. Pure. */
export const STATUSES = [
  'Draft',
  'With Timekeeper',
  'With Production Supervisor',
  'With PPC Team',
  'Returned',
  'Approved',
] as const;
export type SheetStatus = (typeof STATUSES)[number];
export type SheetRow = {
  id: string;
  workpackNumber: string;
  projectRef?: string;
  yardSupervisor?: string;
  workDate: string;
  hours: number;
  status: SheetStatus;
};
export type GridView = 'Project' | 'Facility Type' | 'Yard Supervisor';
export type GridUnit = 'Hours' | 'Time sheets';
export type GridSort = 'Most waiting' | 'Most returned' | 'Most hours' | 'Name';
export const GRID_VIEWS: GridView[] = ['Project', 'Facility Type', 'Yard Supervisor'];
export const GRID_UNITS: GridUnit[] = ['Hours', 'Time sheets'];
export const GRID_SORTS: GridSort[] = ['Most waiting', 'Most returned', 'Most hours', 'Name'];
const WAITING: SheetStatus[] = ['With Timekeeper', 'With Production Supervisor', 'With PPC Team'];

/** The ISO week of the week (Friday to Thursday) a work date is in: the Thursday ending it names it (19 Nov 2026 is Week 47). */
export function weekOfDate(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const toThursday = (4 - date.getUTCDay() + 7) % 7;
  date.setUTCDate(date.getUTCDate() + toThursday);
  return isoWeek(date.toISOString().slice(0, 10));
}

/** 15,689 h reads "15.7k" in a cell; under a thousand it is the number. */
export function compact(n: number): string {
  return n >= 1000 ? `${Number((n / 1000).toPrecision(3))}k` : String(Math.round(n));
}

export function timeSheetGrid(
  rows: SheetRow[],
  view: GridView,
  unit: GridUnit,
  sort: GridSort,
  facilityOf: (projectRef: string) => string | undefined,
) {
  const keyOf = (r: SheetRow) =>
    view === 'Project'
      ? (r.projectRef ?? 'Not set')
      : view === 'Facility Type'
        ? (r.projectRef && facilityOf(r.projectRef)) || 'Not set'
        : (r.yardSupervisor ?? 'No supervisor');
  const groups = new Map<string, SheetRow[]>();
  for (const r of rows) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
  const value = (rs: SheetRow[]) => (unit === 'Hours' ? rs.reduce((t, r) => t + r.hours, 0) : rs.length);
  const built = [...groups].map(([label, rs]) => ({
    label,
    rows: rs,
    cells: STATUSES.map((s) => {
      const mine = rs.filter((r) => r.status === s);
      return { status: s, value: value(mine), hours: mine.reduce((t, r) => t + r.hours, 0), count: mine.length, rows: mine };
    }),
  }));
  const measure = (g: (typeof built)[number], statuses: SheetStatus[]) =>
    g.cells.filter((c) => statuses.includes(c.status)).reduce((t, c) => t + c.value, 0);
  const unknown = (l: string) => (l === 'Not set' || l === 'No supervisor' ? 1 : 0);
  built.sort(
    (a, b) =>
      unknown(a.label) - unknown(b.label) ||
      (sort === 'Most waiting'
        ? measure(b, WAITING) - measure(a, WAITING)
        : sort === 'Most returned'
          ? measure(b, ['Returned']) - measure(a, ['Returned'])
          : sort === 'Most hours'
            ? value(b.rows) - value(a.rows)
            : 0) ||
      a.label.localeCompare(b.label),
  );
  const totals = STATUSES.map((s) => {
    const mine = rows.filter((r) => r.status === s);
    return { status: s, hours: mine.reduce((t, r) => t + r.hours, 0), count: mine.length };
  });
  return { rows: built, totals, max: Math.max(1, ...built.flatMap((g) => g.cells.map((c) => c.value))) };
}
