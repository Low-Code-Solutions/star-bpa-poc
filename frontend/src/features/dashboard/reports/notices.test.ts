import { describe, expect, it } from 'vitest';
import { notices } from './notices';

describe('Leadership notifications, derived (BPA-118, Q8)', () => {
  it('BPA118_noticesAreDerivedFromTheSignalsAndTheLockedWeek', () => {
    const lines = notices({
      waitingOver48: 3,
      reopened: [{ weekEnding: '2026-11-12', reopenedAt: '2026-11-18T08:00:00Z' }],
      lastWeekEnding: '2026-11-12',
      today: '2026-11-19',
    });
    expect(lines.map((l) => l.text)).toEqual([
      '3 time sheets waited more than 48 h; approvers reminded',
      '1 locked weeks reopened by Project Managers',
      'Week 46 locked',
    ]);
    expect(lines.map((l) => l.when)).toEqual(['2026-11-19', '2026-11-18', '2026-11-12']);
  });

  it('BPA118_aNoticeWithZeroIsNotShown', () => {
    expect(notices({ waitingOver48: 0, reopened: [], lastWeekEnding: undefined, today: '2026-11-19' })).toEqual([]);
  });
});
