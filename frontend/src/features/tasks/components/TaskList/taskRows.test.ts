import { describe, expect, it } from 'vitest';
import { taskRow, waitingLevel } from './taskRows';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe('My tasks rows (BPA-148)', () => {
  it('BPA148_theWaitingFigureIsGreenUpTo24hAmberUpTo48hAndRedAbove', () => {
    expect(waitingLevel(ago(5), NOW)).toBe('ok');
    expect(waitingLevel(ago(24), NOW)).toBe('ok');
    expect(waitingLevel(ago(25), NOW)).toBe('soon');
    expect(waitingLevel(ago(48), NOW)).toBe('soon');
    expect(waitingLevel(ago(49), NOW)).toBe('late');
  });

  it('BPA148_aWeeklyTaskShowsItsWeekEndingInReference', () => {
    const row = taskRow(
      { key: '1', name: 'Upload FMS completion report', weekEnding: '2026-12-17', creationDate: ago(3) },
      'Upload',
      undefined,
      NOW,
    );
    expect(row.reference).toBe('Week ending 17-Dec-2026');
  });

  it('BPA148_aWorkPackTaskKeepsItsWorkPackNumberAndATaskWithNeitherShowsADash', () => {
    expect(
      taskRow(
        { key: '1', name: 'x', workpackNumber: 'WP-000001', weekEnding: '2026-12-17', creationDate: ago(3) },
        'x',
        undefined,
        NOW,
      ).reference,
    ).toBe('WP-000001');
    expect(taskRow({ key: '2', name: 'x', creationDate: ago(3) }, 'x', undefined, NOW).reference).toBe('–');
  });
});
