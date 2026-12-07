import { describe, expect, it } from 'vitest';
import { heatLevel, tasksHeat, timeSheetHeat } from './heat';

describe('heatLevel', () => {
  it('BPA118_zeroHasNoColourAndTheMaximumIsTheDarkest', () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(10, 10)).toBe(4);
    expect(heatLevel(1, 10)).toBe(1);
    expect(heatLevel(5, 0)).toBe(0); // no maximum: nothing to compare with
  });
});

describe('tasksHeat', () => {
  const statuses = [
    {
      status: 'Draft',
      count: 3,
      roles: [{ group: 'time-method-analyst', task: 'Confirm Work Pack', count: 3, unit: 'Work Packs', oldestWaitHours: 12 }],
    },
    {
      status: 'Released',
      count: 2,
      roles: [{ group: 'production-planner', task: 'Schedule Work Pack', count: 2, unit: 'Work Packs' }],
    },
    { status: 'In Progress', count: 0, roles: [] },
  ] as Parameters<typeof tasksHeat>[0];

  it('BPA118_everyRoleCardIsARowWithItsCountUnderItsStatusAndNothingElsewhere', () => {
    const heat = tasksHeat(statuses);

    expect(heat.columns).toEqual(['Draft', 'Released', 'In Progress']);
    expect(heat.rows).toHaveLength(2);
    expect(heat.rows[0].cells.map((c) => c.count)).toEqual([3, 0, 0]);
    expect(heat.rows[1].cells.map((c) => c.count)).toEqual([0, 2, 0]);
    expect(heat.rows[0].cells[1].level).toBe(0); // zero shows an empty cell
    expect(heat.rows[0].cells[0].level).toBe(4);
  });

  it('BPA118_noRoleCardsGiveNoRows', () => {
    expect(tasksHeat([{ status: 'Draft', count: 0, roles: [] }] as Parameters<typeof tasksHeat>[0]).rows).toEqual([]);
  });
});

describe('timeSheetHeat', () => {
  const rows = [
    { id: '1', workpackNumber: 'WP-1', yardSupervisor: 'Yard A', status: 'Returned' },
    { id: '2', workpackNumber: 'WP-1', yardSupervisor: 'Yard A', status: 'Approved' },
    { id: '3', workpackNumber: 'WP-2', status: 'Returned' },
    { id: '4', workpackNumber: 'WP-9', yardSupervisor: 'Yard B', status: 'With Timekeeper' },
  ] as Parameters<typeof timeSheetHeat>[0];
  const projectOf = new Map([
    ['WP-1', 'PRJ-139'],
    ['WP-2', 'PRJ-140'],
  ]);

  it('BPA118_countsTimeSheetsByStatusForEachRowOfTheChosenView', () => {
    const heat = timeSheetHeat(rows, 'Yard Supervisor', { projectOf, facilityOf: () => undefined });

    expect(heat.columns).toEqual([
      'Draft',
      'With Timekeeper',
      'With Production Supervisor',
      'With PPC Team',
      'Returned',
      'Approved',
    ]);
    const yardA = heat.rows.find((r) => r.label === 'Yard A');
    expect(yardA?.cells.map((c) => c.count)).toEqual([0, 0, 0, 0, 1, 1]);
    const none = heat.rows.find((r) => r.label === 'No supervisor'); // a time sheet row with no yard supervisor
    expect(none?.cells[4].count).toBe(1);
  });

  it('BPA118_byProjectUsesTheWorkPacksProjectAndAnUnknownWorkPackIsNotSet', () => {
    const heat = timeSheetHeat(rows, 'Project', { projectOf, facilityOf: () => undefined });

    expect(heat.rows.map((r) => r.label).sort()).toEqual(['Not set', 'PRJ-139', 'PRJ-140']);
  });

  it('BPA118_byFacilityTypeUsesTheProjectsFacilityType', () => {
    const heat = timeSheetHeat(rows, 'Facility Type', { projectOf, facilityOf: (p) => (p === 'PRJ-139' ? 'Module' : undefined) });

    expect(heat.rows.map((r) => r.label).sort()).toEqual(['Module', 'Not set']);
  });

  it('BPA118_sortByReturnedPutsTheMostReturnedFirstAndTheDefaultIsByNameWithNotSetLast', () => {
    const more = [
      ...rows,
      { id: '5', workpackNumber: 'WP-9', yardSupervisor: 'Yard B', status: 'Returned' },
      { id: '6', workpackNumber: 'WP-9', yardSupervisor: 'Yard B', status: 'Returned' },
    ] as Parameters<typeof timeSheetHeat>[0];
    const lookup = { projectOf, facilityOf: () => undefined };

    expect(timeSheetHeat(more, 'Yard Supervisor', lookup).rows.map((r) => r.label)).toEqual([
      'Yard A',
      'Yard B',
      'No supervisor',
    ]);
    expect(timeSheetHeat(more, 'Yard Supervisor', lookup, 'Returned').rows.map((r) => r.label)).toEqual([
      'Yard B',
      'Yard A',
      'No supervisor',
    ]); // Yard B 2, Yard A 1, No supervisor 1
  });
});

import { DEPARTMENT_OF, openTasksHeat } from './heat';

describe('open tasks by persona and project (BPA-118 PR 2)', () => {
  const open = [
    { projectRef: 'PRJ-139', group: 'timekeeper', count: 4 },
    { projectRef: 'PRJ-140', group: 'timekeeper', count: 1 },
    { projectRef: 'PRJ-139', group: 'production-planner', count: 2 },
  ];

  it('BPA118_tasksPendingHeatHasADepartmentAndAPersonaPerRowAndAProjectPerColumn', () => {
    const h = openTasksHeat(open, ['PRJ-139', 'PRJ-140']);
    expect(h.columns).toEqual(['PRJ-139', 'PRJ-140']);
    const rows = h.rows.map((r) => [r.sub, r.label, r.cells.map((c) => c.count)]);
    expect(rows).toEqual([
      ['PPC', 'Production Planner', [2, 0]],
      ['Production', 'Timekeeper', [4, 1]],
    ]);
    expect(h.rows[1].cells[0].level).toBe(4);
    expect(h.rows[1].cells[1].level).toBe(1);
  });

  it('BPA118_everyGroupHasADepartment', () => {
    expect(Object.values(DEPARTMENT_OF).every(Boolean)).toBe(true);
    expect(DEPARTMENT_OF['project-engineer']).toBe('Engineering');
  });

  it('BPA118_aProjectNotSelectedIsLeftOutOfTheColumns', () => {
    expect(openTasksHeat(open, ['PRJ-140']).rows.map((r) => r.label)).toEqual(['Timekeeper']);
  });
});
