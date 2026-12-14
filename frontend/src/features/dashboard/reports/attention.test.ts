import { describe, expect, it } from 'vitest';
import { needsAttention, type AttentionInput } from './attention';

const none: AttentionInput = {
  projects: [],
  sheets: [],
  cbs: [],
  gaps: [],
  signals: { retractionsWaiting: 0, fmsRowsNotRead: 0, reopenedWeeks: [], cbs: [] },
};
const by = (input: AttentionInput, key: string) => needsAttention(input).find((i) => i.label === key)!;
const sheet = (over: Record<string, unknown>) =>
  ({
    id: 'a',
    workpackNumber: 'WP-1',
    workDate: '2026-11-10',
    hours: 8,
    phase: 'Cutting',
    status: 'With Timekeeper',
    ...over,
  }) as AttentionInput['sheets'][number];

describe('Needs attention (BPA-118; every threshold is an ASSUMPTION of the prototype)', () => {
  it('BPA118_attentionListsTheNineRulesInThePrototypeOrder', () => {
    expect(needsAttention(none).map((i) => i.label)).toEqual([
      'Projects behind plan',
      'Hours waiting over 48 h',
      'Time sheets returned',
      'Cost variance > 15%',
      'Headcount gap next week',
      'Open revision notices',
      'Progress retractions waiting',
      'Locked weeks reopened',
      'FMS report rows not read',
    ]);
  });

  it('BPA118_attentionZeroShowsItsNoSentenceAndOpensNoDrawer', () => {
    const items = needsAttention(none);
    expect(items.every((i) => i.count === 0)).toBe(true);
    expect(items.map((i) => i.detail)).toEqual([
      'All selected projects on plan',
      'No hours waiting over 48 h',
      'No returned time sheets',
      'No CBS line above 15%',
      'Enough people for next week',
      'No open revision notices',
      'No retractions waiting',
      'No reopened weeks',
      'All report rows read',
    ]);
  });

  it('BPA118_hoursWaitingCountsMoreThan48Hours', () => {
    const i = by(
      { ...none, sheets: [sheet({ waitingHours: 48 }), sheet({ id: 'b', waitingHours: 49, status: 'With PPC Team' })] },
      'Hours waiting over 48 h',
    );
    expect(i.count).toBe(1);
    expect(i.detail).toBe('Longest at PPC Team · 49 h');
    expect(i.drawer.rows).toHaveLength(1);
  });

  it('BPA118_returnedSheetsCountReturnedAndReturnedTwice', () => {
    const i = by(
      {
        ...none,
        sheets: [
          sheet({ status: 'Returned', returnedTimes: 1 }),
          sheet({ id: 'b', status: 'Returned', returnedTimes: 2 }),
          sheet({ id: 'c', status: 'Approved' }),
        ],
      },
      'Time sheets returned',
    );
    expect(i.count).toBe(2);
    expect(i.detail).toBe('1 returned twice');
  });

  it('BPA118_behindPlanIsMoreThanThreePercentBelowPlan', () => {
    const project = (earnedPct: number, deltaHours: number) => ({
      projectRef: 'PRJ-139',
      name: 'Synthetic Module Package A',
      estimatedHours: 1000,
      earnedPct,
      deltaHours,
    });
    expect(by({ ...none, projects: [project(97, -30)] }, 'Projects behind plan').count).toBe(0); // -3.0%
    const behind = by({ ...none, projects: [project(96.9, -31)] }, 'Projects behind plan'); // -3.1%
    expect(behind.count).toBe(1);
    expect(behind.detail).toBe('Synthetic Module Package A furthest behind (-31 h)');
  });

  it('BPA118_costVarianceAboveFifteenPercentSkipsLinesWithEarnedUpToFiftyHours', () => {
    const line = (cbsCode: string, actualHours: number, earnedHours: number) => ({
      cbsCode,
      budgetHours: 500,
      actualHours,
      earnedHours,
    });
    expect(by({ ...none, cbs: [line('A', 230, 200)] }, 'Cost variance > 15%').count).toBe(0); // exactly 15%
    expect(by({ ...none, cbs: [line('A', 231, 200)] }, 'Cost variance > 15%').count).toBe(1);
    expect(by({ ...none, cbs: [line('A', 100, 50)] }, 'Cost variance > 15%').count).toBe(0); // earned 50 h is skipped
    expect(by({ ...none, cbs: [line('CBS-1', 231, 200)] }, 'Cost variance > 15%').detail).toBe('CBS CBS-1 +16%');
  });

  it('BPA118_headcountGapListsTheShortPositions', () => {
    const i = by(
      {
        ...none,
        gaps: [
          { position: 'Welder', gap: -2, gapLabel: '2 short' },
          { position: 'Fitter', gap: -1, gapLabel: '1 short' },
        ],
      },
      'Headcount gap next week',
    );
    expect(i.count).toBe(2);
    expect(i.detail).toBe('Welder 2 short · +1 more Positions');
  });

  it('BPA118_signalsGiveRetractionsReopenedWeeksAndRowsNotRead', () => {
    const s = {
      retractionsWaiting: 2,
      fmsRowsNotRead: 3,
      reopenedWeeks: [
        { weekEnding: '2026-11-12', reopenedBy: 'project-manager', reopenedAt: '2026-11-18T08:00:00Z', reason: 'Late hours' },
      ],
      cbs: [],
    };
    const items = needsAttention({ ...none, signals: s });
    expect(items.find((i) => i.label === 'Progress retractions waiting')!.count).toBe(2);
    expect(items.find((i) => i.label === 'FMS report rows not read')!.detail).toBe('3 rows not read');
    const reopened = items.find((i) => i.label === 'Locked weeks reopened')!;
    expect(reopened.detail).toBe('Week 46 · reopened');
    expect(reopened.drawer.rows[0]).toContain('Late hours');
  });

  it('BPA148_theRetractionAndFmsPanelsListTheirRowsWithAWorkPackLink', () => {
    const input = {
      ...none,
      lastWeek: 46,
      signals: {
        ...none.signals,
        retractionsWaiting: 2,
        fmsRowsNotRead: 1,
        retractions: [
          { workpackNumber: 'WP-001042', projectRef: 'FC-2026-003', previousPct: 20, reportedPct: 15 },
          { workpackNumber: 'WP-001059', projectRef: 'FC-2026-006', previousPct: 0, reportedPct: 0 },
        ],
        fmsRowsNotReadList: [{ workpackNumber: 'WP-001100', projectRef: 'FC-2026-008', outcome: 'Invalid' }],
      },
    };
    const retr = by(input, 'Progress retractions waiting').drawer;
    expect(retr.head).toEqual(['Work Pack', 'Project', 'Week 46 %', 'Reported %']);
    expect(retr.rows[0]).toEqual(['WP-001042', 'FC-2026-003', '20%', '15%']);
    expect(retr.links).toEqual(['/workpacks/WP-001042', '/workpacks/WP-001059']);
    const fms = by(input, 'FMS report rows not read').drawer;
    expect(fms.rows).toEqual([['FC-2026-008', 'WP-001100', 'Not read']]);
    expect(fms.links).toEqual(['/workpacks/WP-001100']);
  });
});
