import { describe, expect, it } from 'vitest';
import { quickPicks } from './dates';

describe("the quick date picks of the Leadership header (BPA-118 PR 2; the prototype's five, ASSUMPTION for the arithmetic)", () => {
  const picks = quickPicks('2026-11-19', { from: '2026-11-20', to: '2026-11-26' });

  it('BPA118_quickPicksUseTheBusinessDateAndTheOpenWeek', () => {
    expect(picks.map((p) => p.label)).toEqual([
      'This week (open)',
      'Last week',
      'Last 4 weeks',
      'Month to date',
      'Last 3 months',
    ]);
    expect(picks[0]).toMatchObject({ from: '2026-11-20', to: '2026-11-26' });
    expect(picks[1]).toMatchObject({ from: '2026-11-13', to: '2026-11-19' });
    expect(picks[2]).toMatchObject({ from: '2026-10-23', to: '2026-11-19' });
    expect(picks[3]).toMatchObject({ from: '2026-11-01', to: '2026-11-19' });
    expect(picks[4]).toMatchObject({ from: '2026-08-20', to: '2026-11-19' });
  });
});
