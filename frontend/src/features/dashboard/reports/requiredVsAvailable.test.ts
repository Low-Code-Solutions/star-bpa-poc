import { describe, expect, it } from 'vitest';
import { requiredVsAvailable } from './requiredVsAvailable';

const next = {
  from: '2026-11-20',
  to: '2026-11-26',
  positions: [
    { position: 'Welder', available: 3, onLeave: 1 },
    { position: 'Rigger', available: 1, onLeave: 0 },
  ],
};
const wp = (over: Record<string, unknown>) =>
  ({
    status: 'In Progress',
    plannedStart: '2026-11-10',
    plannedEnd: '2026-11-30',
    estimatedHours: 840,
    earnedHours: 420,
    phases: ['Cutting', 'Welding'],
    ...over,
  }) as Parameters<typeof requiredVsAvailable>[0]['workpacks'][number];
const row = (rows: ReturnType<typeof requiredVsAvailable>, p: string) => rows.find((r) => r.position === p)!;

describe('Required vs Available next week (BPA-118; ASSUMPTION of the prototype, Q3)', () => {
  it('BPA118_requiredIsHoursPerWeekOverPositionsOver60', () => {
    // 840 h over 3 weeks (10 to 30 Nov) = 280 h a week; half earned, so the second of two phases (Welding): 4 positions; 280 / 4 / 60 = 1.17 each
    const rows = requiredVsAvailable({ workpacks: [wp({})], nextWeek: next });
    expect(row(rows, 'Welder').required).toBe(1);
    expect(row(rows, 'Pipe Fitter').required).toBe(1);
    expect(row(rows, 'Electrician').required).toBe(0);
  });

  it('BPA118_gapLabelsShortOkAndSpare', () => {
    const rows = requiredVsAvailable({ workpacks: [wp({ estimatedHours: 2520, earnedHours: 1260 })], nextWeek: next }); // 840 h a week, half earned so Welding: 3.5 each, rounds to 4; Welder has 3
    expect(row(rows, 'Welder')).toMatchObject({ required: 4, available: 3, gap: -1, gapLabel: '1 short' });
    const ok = requiredVsAvailable({
      workpacks: [],
      nextWeek: { ...next, positions: [{ position: 'Welder', available: 0, onLeave: 0 }] },
    });
    expect(row(ok, 'Welder').gapLabel).toBe('OK');
    const spare = requiredVsAvailable({
      workpacks: [],
      nextWeek: { ...next, positions: [{ position: 'Welder', available: 2, onLeave: 0 }] },
    });
    expect(row(spare, 'Welder').gapLabel).toBe('+2');
  });

  it('BPA118_aWorkPackWithNoScheduleAddsNoRequiredHours', () => {
    const rows = requiredVsAvailable({
      workpacks: [
        wp({ plannedStart: undefined, plannedEnd: undefined }),
        wp({ status: 'Released', plannedStart: undefined, plannedEnd: undefined }),
      ],
      nextWeek: next,
    });
    expect(rows.every((r) => r.required === 0)).toBe(true);
  });

  it('BPA118_aReleasedWorkPackCountsOnlyWhenItStartsNextWeek', () => {
    const starts = requiredVsAvailable({
      workpacks: [
        wp({
          status: 'Released',
          plannedStart: '2026-11-22',
          plannedEnd: '2026-12-12',
          estimatedHours: 2520,
          earnedHours: 0,
          phases: ['Cutting', 'Welding'],
        }),
      ],
      nextWeek: next,
    });
    expect(row(starts, 'Fitter').required).toBeGreaterThan(0); // first phase, Cutting: Fitter and Grinder
    const later = requiredVsAvailable({
      workpacks: [wp({ status: 'Released', plannedStart: '2026-11-27', plannedEnd: '2026-12-12' })],
      nextWeek: next,
    });
    expect(later.every((r) => r.required === 0)).toBe(true);
  });

  it('BPA118_positionsOutsideThePrototypeListAreKeptAfterIt', () => {
    const rows = requiredVsAvailable({ workpacks: [], nextWeek: next });
    expect(rows.map((r) => r.position)).toEqual([
      'Fitter',
      'Pipe Fitter',
      'Welder',
      'Grinder',
      'Blaster',
      'Painter',
      'Electrician',
      'Rigger',
    ]);
    expect(row(rows, 'Rigger').available).toBe(1);
  });
});
