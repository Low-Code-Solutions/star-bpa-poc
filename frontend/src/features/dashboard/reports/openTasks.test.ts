import { describe, expect, it } from 'vitest';
import { openTasksDonut, openTasksHeat } from './openTasks';

const rows = [
  { group: 'time-method-analyst', task: 'Confirm Work Pack', projectRef: 'P1', waitHours: 10 }, // PPC
  { group: 'production-planner', task: 'Schedule Work Pack', projectRef: 'P1', waitHours: 60 }, // PPC, overdue
  { group: 'supervisor', task: 'Book daily hours', projectRef: 'P2', waitHours: 80 }, // Production, overdue
  { group: 'project-engineer', task: 'Sign off release', projectRef: 'P2' }, // Engineering, no wait stored
  { group: 'project-manager', task: "Approve the week's progress", projectRef: 'P3', waitHours: 30 }, // Project Management
];

describe('BPA148 open tasks donut (Leadership Tasks pending)', () => {
  it('BPA148_byDepartmentCountsTheOpenTasksAndHowManyWaitedOver48Hours', () => {
    const d = openTasksDonut(rows, 'Department');
    expect(d.total).toBe(5);
    expect(d.overdue).toBe(2);
    expect(d.groups.map((g) => [g.label, g.count, g.overdue])).toEqual([
      ['PPC', 2, 1],
      ['Production', 1, 1],
      ['Engineering', 1, 0],
      ['Project Management', 1, 0],
    ]);
  });
  it('BPA148_byWaitingTimeUsesTheFourBucketsAndLeavesOutATaskWithNoStoredStart', () => {
    const d = openTasksDonut(rows, 'Waiting time');
    expect(d.groups.map((g) => [g.label, g.count])).toEqual([
      ['Under 24 h', 1],
      ['24–48 h', 1],
      ['48–72 h', 1],
      ['Over 72 h', 1],
    ]);
    expect(d.groups.every((g) => g.overdue === 0)).toBe(true); // the age view does not show an overdue pill
    expect(d.total).toBe(5); // the ring total is every open task; the one with no start is in no slice
    expect(d.withoutWait).toBe(1);
  });
  it('BPA148_aDepartmentWithNoOpenTaskIsNotListed', () => {
    expect(openTasksDonut([rows[0]], 'Department').groups.map((g) => g.label)).toEqual(['PPC']);
  });
});

describe('BPA148 open tasks heat (Leadership Tasks pending)', () => {
  it('BPA148_theHeatGroupsTheRowsByDepartmentAndCountsTheFourWaitingBuckets', () => {
    const h = openTasksHeat(rows);
    expect(h.departments.map((d) => [d.label, d.open, d.overdue])).toEqual([
      ['PPC', 2, 1],
      ['Production', 1, 1],
      ['Engineering', 1, 0],
      ['Project Management', 1, 0],
    ]);
    const ppc = h.departments[0].rows;
    expect(ppc.map((r) => [r.persona, r.task, r.cells.map((c) => c.length), r.total])).toEqual([
      ['Time & Method Analyst', 'Confirm Work Pack', [1, 0, 0, 0], 1],
      ['Production Planner', 'Schedule Work Pack', [0, 0, 1, 0], 1],
    ]);
    expect(h.departments[2].rows[0].total).toBe(1); // no stored start: in the total, in no bucket
    expect(h.departments[2].rows[0].cells.every((c) => c.length === 0)).toBe(true);
    expect(h.max).toBe(1);
  });
});
