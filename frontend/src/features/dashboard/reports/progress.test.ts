import { describe, expect, it } from 'vitest';
import {
  HOURS_PER_WORKER_WEEK,
  isoWeek,
  leadershipSummary,
  progressFigures,
  utilization,
  utilizationUsesSelectedDates,
} from './progress';

// BPA-118 checkpoint 3 (plan BPA-118): the rules of the Leadership "Progress to date", its Production Resource Utilization and the Summary sentence, from docs/ui-prototype/02-Leadership-dashboard.html.
// Every rule is an ASSUMPTION (no Jira or FRD source) and lives in one place: this file's functions.
describe('progressFigures', () => {
  it('BPA118_earnedBehindPlanIsStatedInPointsOfTheEstimateAndHoursToRecover', () => {
    const p = progressFigures({ estimated: 1000, plan: 400, earned: 350, actual: 380 });

    expect(p.earnedPct).toBe(35);
    expect(p.behindPoints).toBe(5);
    expect(p.verdict).toBe('5 points behind plan · 50 h to recover');
    expect(p.actualVsEarnedPct).toBe(9); // (380 - 350) / 350
  });

  it('BPA118_oneOrZeroPointsBehindReadsSingularOrOnPlan', () => {
    expect(progressFigures({ estimated: 1000, plan: 351, earned: 350 }).behindPoints).toBe(0); // 0.1 point rounds to 0: on or ahead
    expect(progressFigures({ estimated: 1000, plan: 351, earned: 350 }).verdict).toBe('On or ahead of plan');
    expect(progressFigures({ estimated: 1000, plan: 360, earned: 350 }).verdict).toBe('1 point behind plan · 10 h to recover');
    expect(progressFigures({ estimated: 1000, plan: 300, earned: 350 }).verdict).toBe('On or ahead of plan');
  });

  it('BPA118_theBarsAreCappedAtTheEstimate', () => {
    const p = progressFigures({ estimated: 100, plan: 150, earned: 120, actual: 130 });

    expect(p.bars).toEqual({ earned: 100, plan: 100, actual: 100 });
  });

  it('BPA118_noEstimateOrNoEarnedHoursStatesNothing', () => {
    expect(progressFigures({ estimated: 0, plan: 0, earned: 0 }).verdict).toBeUndefined();
    expect(progressFigures({ estimated: 500 }).verdict).toBeUndefined(); // no locked week: no earned hours, no plan
    expect(progressFigures({ estimated: 500, earned: 100 }).verdict).toBeUndefined(); // no plan
  });
});

describe('utilization', () => {
  it('BPA118_utilizationIsApprovedHoursOverWorkersTimesSixtyHoursTimesWeeks', () => {
    expect(HOURS_PER_WORKER_WEEK).toBe(60);
    expect(utilization({ approvedHours: 300, workers: 10, from: '2026-11-13', to: '2026-11-19' })).toBe(50); // 300 / (10 x 60 x 1 week)
    expect(utilization({ approvedHours: 600, workers: 10, from: '2026-11-13', to: '2026-12-10' })).toBe(25); // 4 weeks
  });

  it('BPA118_utilizationWithNoWorkersIsADashAndAboveAHundredIsCapped', () => {
    expect(utilization({ approvedHours: 100, workers: 0, from: '2026-11-13', to: '2026-11-19' })).toBeUndefined();
    expect(utilization({ approvedHours: 9999, workers: 1, from: '2026-11-13', to: '2026-11-19' })).toBe(100);
  });

  it('BPA118_aPartWeekCountsAsAWholeWeek', () => {
    expect(utilization({ approvedHours: 30, workers: 1, from: '2026-11-13', to: '2026-11-15' })).toBe(50);
  });
});

describe('isoWeek', () => {
  it('BPA118_theWeekNumberIsTheIsoWeekOfTheThursdayWeekEnding', () => {
    expect(isoWeek('2026-11-19')).toBe(47); // the prototype's "Week 47"
    expect(isoWeek('2026-11-12')).toBe(46);
    expect(isoWeek('2027-01-07')).toBe(1); // a week that crosses the year
  });
});

describe('leadershipSummary', () => {
  it('BPA118_theSummaryNamesTheLockedWeekThePlanGapAndTheActualVersusEarned', () => {
    expect(leadershipSummary({ week: 46, behindPoints: 5, actualVsEarnedPct: 9 })).toBe(
      'Up to Week 46: earned man-hours are 5 points behind the P6 plan; actual hours are 9% above earned.',
    );
    expect(leadershipSummary({ week: 46, behindPoints: 0, actualVsEarnedPct: -4 })).toBe(
      'Up to Week 46: earned man-hours are on or ahead of plan; actual hours are 4% below earned.',
    );
  });

  it('BPA118_theSummarySaysSoWhenNoWeekIsLockedYet', () => {
    expect(leadershipSummary({})).toBe('No week is locked yet, so earned man-hours are not stated.');
  });
});

describe("the whole Summary (BPA-118 PR 2; the prototype's three sentences)", () => {
  const base = { week: 46, behindPoints: 4, actualVsEarnedPct: 6 };

  it('BPA118_summaryAddsTheReturnedAndWaitingSentences', () => {
    expect(leadershipSummary({ ...base, returned: 2, waiting: { count: 3, longestStage: 'Timekeeper' } })).toBe(
      'Up to Week 46: earned man-hours are 4 points behind the P6 plan; actual hours are 6% above earned. In the selected dates, 2 time sheets were returned. Right now, 3 hour packages have waited over 48 h, longest with the Timekeeper.',
    );
  });

  it('BPA118_summarySaysNoTimeSheetsReturnedAndNoHoursWaiting', () => {
    expect(leadershipSummary({ ...base, returned: 0, waiting: { count: 0 } })).toBe(
      'Up to Week 46: earned man-hours are 4 points behind the P6 plan; actual hours are 6% above earned. In the selected dates, no time sheets were returned. Right now, no hours have waited over 48 h.',
    );
  });

  it('BPA118_summaryNamesOneProjectAndTheFurthestBehindOfSeveral', () => {
    expect(leadershipSummary({ ...base, projectName: 'Synthetic Module Package A' })).toMatch(
      /^Synthetic Module Package A, up to Week 46: /,
    );
    expect(leadershipSummary({ ...base, furthestBehind: ['A', 'B'] })).toContain(
      'behind the P6 plan, furthest behind A and B; actual hours',
    );
  });
});

describe('BPA148 utilization of an open week', () => {
  it('BPA148_anOpenWeekWithAFewApprovedHoursShowsTheLastLockedWeek', () => {
    expect(utilizationUsesSelectedDates(300, '2026-12-18', '2026-12-10')).toBe(false);
  });
  it('BPA148_aRangeThroughALockedWeekOrWithNoLockedWeekUsesTheSelectedDates', () => {
    expect(utilizationUsesSelectedDates(300, '2026-12-04', '2026-12-10')).toBe(true);
    expect(utilizationUsesSelectedDates(300, '2026-12-18', undefined)).toBe(true);
    expect(utilizationUsesSelectedDates(0, '2026-12-04', '2026-12-10')).toBe(false);
  });
});
