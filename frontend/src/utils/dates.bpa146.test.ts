import { describe, expect, it } from 'vitest';
import { showDate, showInstantDate } from '@/utils/dates';
import { handOffMessage } from '@/utils/handOff';

// BPA-146 CP0 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows A22, I5, I1): the prototype shows every date as DD-Mon-YYYY ("18-Nov-2026"), and every hand-off as
// "<message> Next step: <Persona>." (decision of Ahsan, 3 Dec 2026, C-G and C-F).
describe('BPA-146 dates and hand-off text', () => {
  it('BPA146_aDateShowsAsDdMonYyyyWithHyphens', () => {
    expect(showDate('2026-11-01')).toBe('01-Nov-2026');
    expect(showDate('2026-12-31')).toBe('31-Dec-2026'); // the last day of the year
    expect(showDate('2026-01-09')).toBe('09-Jan-2026'); // a one-digit day keeps its zero
    expect(showDate('')).toBe(''); // no date, no text
    expect(showDate(undefined)).toBe('');
  });

  it('BPA146_anInstantShowsAsItsRiyadhBusinessDateInTheSameFormat', () => {
    expect(showInstantDate('2026-11-04T22:30:00Z')).toBe('05-Nov-2026'); // 01:30 on the 5th in Riyadh
    expect(showInstantDate('2026-11-04T20:59:00Z')).toBe('04-Nov-2026'); // 23:59 on the 4th
    expect(showInstantDate(undefined)).toBe('');
  });

  it('BPA146_aHandOffNamesTheNextPersona', () => {
    expect(handOffMessage('WP-001248 created as Draft.', 'time-method-analyst')).toBe(
      'WP-001248 created as Draft. Next step: Time & Method Analyst.',
    );
    expect(handOffMessage('WP-001248 released.', 'production-planner')).toBe(
      'WP-001248 released. Next step: Production Planner.',
    );
    expect(handOffMessage('WP-001248 scheduled from 2026-12-03.', 'production-team')).toBe(
      'WP-001248 scheduled from 2026-12-03. Next step: Production Team.',
    );
  });

  it('BPA146_aHandOffWithNoNextPersonaIsJustTheMessage', () => {
    expect(handOffMessage('WP-001248 corrected (still Draft).')).toBe('WP-001248 corrected (still Draft).');
    expect(handOffMessage('WP-001248 corrected (still Draft).', 'not-a-group')).toBe(
      'WP-001248 corrected (still Draft). Next step: not-a-group.',
    ); // an unknown group is shown as it is
  });
});

// BPA-148: the text after a Work Pack is created.
describe('BPA148_createdMessage', () => {
  it('BPA148_namesTheWorkPackAndTheNextStep', async () => {
    const { createdMessage } = await import('./handOff');
    expect(createdMessage('WP-001248')).toBe('Work Pack created successfully (WP-001248), Next step: Confirm Work Pack');
    expect(createdMessage()).toBe('Work Pack created successfully, Next step: Confirm Work Pack');
  });
});
