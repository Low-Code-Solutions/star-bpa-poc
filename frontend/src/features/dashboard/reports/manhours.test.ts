import { describe, expect, it } from 'vitest';
import { overrunRows, phaseCards, weeklyBars } from './manhours';

describe('BPA148 Leadership Man-hours figures', () => {
  it('BPA148_theWeeklyBarsAreNamedByTheISOWeekOfTheWeekEndingAndScaledToTheLargestBar', () => {
    const { bars, max } = weeklyBars([
      { weekEnding: '2026-11-12', locked: true, earnedHours: 45, actualHours: 8 },
      { weekEnding: '2026-11-19', locked: false, actualHours: 60 },
    ]);
    expect(bars.map((b) => b.label)).toEqual(['W46', 'W47']);
    expect(bars[1].earned).toBeUndefined();
    expect(max).toBe(60);
  });
  it('BPA148_theOverrunListSortsByActualMinusEarnedAndCanGroupByFacilityType', () => {
    const projects = [
      { projectRef: 'P1', name: 'One', facilityType: 'Module', estimatedHours: 1000, earnedPct: 50, actualHours: 700 }, // earned 500, overrun 200
      { projectRef: 'P2', name: 'Two', facilityType: 'Module', estimatedHours: 200, earnedPct: 50, actualHours: 90 }, // earned 100, overrun -10
      { projectRef: 'P3', name: 'Three', facilityType: 'Skid', estimatedHours: 400, earnedPct: 25, actualHours: 150 }, // earned 100, overrun 50
      { projectRef: 'P4', name: 'No figures' },
    ];
    expect(overrunRows(projects, 'Project', 'Biggest overrun').map((r) => [r.label, Math.round(r.overrun)])).toEqual([
      ['One', 200],
      ['Three', 50],
      ['Two', -10],
    ]);
    expect(overrunRows(projects, 'Facility Type', 'Biggest overrun').map((r) => [r.label, Math.round(r.overrun)])).toEqual([
      ['Module', 190],
      ['Skid', 50],
    ]);
    expect(overrunRows(projects, 'Project', 'Largest estimate').map((r) => r.label)).toEqual(['One', 'Three', 'Two']);
  });
  it('BPA148_aPhaseCardStatesEarnedPlanBehindAndActualAgainstEarned', () => {
    const [c] = phaseCards([
      {
        phase: 'Cutting',
        estimatedHours: 1000,
        earnedHours: 440,
        planHours: 500,
        actualHours: 594,
        workpacks: { draft: 1, released: 2, inProgress: 3, completed: 4 },
      },
    ]);
    expect([c.earnedPct, c.planPct, c.behind, c.actualVsEarnedPct, c.workpackTotal]).toEqual([44, 50, 6, 35, 10]);
  });
  it('BPA148_aPhaseWithNoLockedWeekHasNoEarnedAndNoVerdict', () => {
    const [c] = phaseCards([{ phase: 'Welding', estimatedHours: 100, actualHours: 5 }]);
    expect([c.earnedPct, c.behind, c.actualVsEarnedPct]).toEqual([undefined, undefined, undefined]);
  });
});
