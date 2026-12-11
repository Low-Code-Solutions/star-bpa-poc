import { describe, expect, it } from 'vitest';
import { compact, timeSheetGrid, weekOfDate, type SheetRow } from './timesheets';

const row = (id: string, projectRef: string, status: SheetRow['status'], hours: number, yardSupervisor?: string): SheetRow => ({
  id,
  workpackNumber: 'WP',
  projectRef,
  yardSupervisor,
  workDate: '2026-11-14',
  hours,
  status,
});
const rows = [
  row('a', 'P1', 'With Timekeeper', 10, 'Y1'),
  row('b', 'P1', 'Returned', 4, 'Y1'),
  row('c', 'P2', 'With PPC Team', 30, 'Y2'),
  row('d', 'P2', 'Approved', 100),
  row('e', 'P3', 'Draft', 5, 'Y2'),
];

describe('BPA148 Leadership Time sheets figures', () => {
  it('BPA148_theGridCountsHoursOrTimeSheetsByStatusAndSortsByMostWaitingFirst', () => {
    const hours = timeSheetGrid(rows, 'Project', 'Hours', 'Most waiting', () => undefined);
    expect(hours.rows.map((g) => g.label)).toEqual(['P2', 'P1', 'P3']); // 30 h waiting, 10 h, 0 h
    expect(hours.rows[0].cells.map((c) => c.value)).toEqual([0, 0, 0, 30, 0, 100]);
    const sheets = timeSheetGrid(rows, 'Project', 'Time sheets', 'Most waiting', () => undefined);
    expect(sheets.rows[0].cells.map((c) => c.value)).toEqual([0, 1, 0, 0, 1, 0]);
    expect(hours.totals.map((t) => [t.hours, t.count])).toEqual([
      [5, 1],
      [10, 1],
      [0, 0],
      [30, 1],
      [4, 1],
      [100, 1],
    ]);
  });
  it('BPA148_theGridGroupsByYardSupervisorWithNoSupervisorLastAndByFacilityType', () => {
    const y = timeSheetGrid(rows, 'Yard Supervisor', 'Hours', 'Name', () => undefined);
    expect(y.rows.map((g) => g.label)).toEqual(['Y1', 'Y2', 'No supervisor']);
    const f = timeSheetGrid(rows, 'Facility Type', 'Hours', 'Name', (p) => (p === 'P3' ? undefined : 'Module'));
    expect(f.rows.map((g) => g.label)).toEqual(['Module', 'Not set']);
  });
  it('BPA148_aWorkDateIsInTheWeekOfItsThursdayAndAThousandHoursReadsAsK', () => {
    expect(weekOfDate('2026-11-14')).toBe(47); // Saturday, the week ending Thursday 19 Nov
    expect(weekOfDate('2026-11-19')).toBe(47);
    expect(weekOfDate('2026-11-20')).toBe(48); // Friday starts the next week
    expect([compact(15689), compact(59800), compact(950)]).toEqual(['15.7k', '59.8k', '950']);
  });
});
