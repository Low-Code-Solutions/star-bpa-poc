import { describe, expect, it } from 'vitest';
import { timeline } from './timeline';

const w = (n: string, projectRef: string, over: Record<string, unknown> = {}) =>
  ({
    workpackNumber: n,
    projectRef,
    status: 'In Progress',
    plannedStart: '2026-11-10',
    plannedEnd: '2026-11-30',
    estimatedHours: 100,
    earnedHours: 50,
    ...over,
  }) as Parameters<typeof timeline>[0]['workpacks'][number];

describe('Timeline (BPA-118)', () => {
  const t = timeline({
    workpacks: [
      w('WP-1', 'PRJ-139'),
      w('WP-2', 'PRJ-139', { plannedStart: '2026-11-01', plannedEnd: '2026-11-15', earnedHours: 100 }),
      w('WP-3', 'PRJ-139', { status: 'Released', plannedStart: undefined, plannedEnd: undefined }),
      w('WP-4', 'PRJ-140', { plannedStart: '2026-12-01', plannedEnd: '2026-12-31', earnedHours: 0 }),
    ],
    projects: [
      { projectRef: 'PRJ-139', name: 'A' },
      { projectRef: 'PRJ-140', name: 'B' },
      { projectRef: 'PRJ-142', name: 'C' },
    ],
    today: '2026-11-19',
  });

  it('BPA118_timelineBarsRunFromTheFirstStartToTheLastEnd', () => {
    expect(t.axis).toEqual({ from: '2026-11-01', to: '2026-12-31' });
    const a = t.rows.find((r) => r.projectRef === 'PRJ-139')!;
    expect(a.start).toBe('2026-11-01');
    expect(a.end).toBe('2026-11-30');
    expect(a.earnedPct).toBe(75); // (50 + 100) of 200 h
  });

  it('BPA118_aDraftOrUnscheduledWorkPackHasNoBarAndAProjectWithNoDatesIsLeftOut', () => {
    const a = t.rows.find((r) => r.projectRef === 'PRJ-139')!;
    expect(a.workpacks.map((x) => x.workpackNumber)).toEqual(['WP-2', 'WP-1']);
    expect(t.rows.map((r) => r.projectRef)).toEqual(['PRJ-139', 'PRJ-140']);
  });

  it('BPA118_theTodayMarkerIsInsideTheAxis', () => {
    expect(t.todayPct).toBeGreaterThan(0);
    expect(t.todayPct).toBeLessThan(100);
    expect(t.todayPct).toBeCloseTo((18 / 61) * 100, 1);
  });

  it('BPA118_aBarPositionIsAPercentageOfTheAxis', () => {
    const a = t.rows.find((r) => r.projectRef === 'PRJ-139')!;
    expect(a.leftPct).toBe(0);
    expect(a.widthPct).toBeCloseTo((30 / 61) * 100, 1); // 1 to 30 Nov on an axis of 61 days
  });
});
