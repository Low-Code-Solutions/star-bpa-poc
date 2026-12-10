import { describe, expect, it } from 'vitest';
import { SECTION_TITLES, openWeek, personaGroup, sectionsFor } from './sections';

// BPA-127: the role-to-section layout (U-D84, U-D86) and the default date range. The screen tests are in tests/integration/Dashboard.test.tsx.
describe('dashboard sections', () => {
  it('hasTheNineSectionsInTheAgreedOrder', () => {
    expect([...SECTION_TITLES]).toEqual([
      'Summary',
      'Needs attention',
      'Where is work waiting?',
      'Progress to date',
      'Projects & Work Packs',
      'Tasks pending',
      'Man-hours and progress',
      'Man-hours by phase',
      'Manpower',
    ]);
  });

  it('givesEachRoleItsSectionsFromTheJiraTable', () => {
    expect(sectionsFor(['project-engineer'])).toEqual([1, 2, 3, 4, 5, 6]);
    // BPA-148 (Ahsan, 10 Dec 2026): sections 7 (Man-hours and progress), 8 (Man-hours by phase) and 9 (Manpower) left every Dashboard; they are the Man-hours and Manpower pages
    expect(sectionsFor(['cost-controller'])).toEqual([1, 2, 4, 6]);
    expect(sectionsFor(['ppc-team'])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sectionsFor(['production-team'])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sectionsFor(['supervisor'])).toEqual([1, 2, 3, 6]);
    expect(sectionsFor(['production-supervisor'])).toEqual([1, 2, 3, 4, 6]);
  });

  it('BPA118_leadershipSeesTheSixSectionsInTheAgreedOrder', () => {
    expect(sectionsFor(['leadership'])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(personaGroup(['leadership'])).toBe('leadership');
  });

  it('showsSummaryAndNeedsAttentionToAUserInNoKnownGroup', () => {
    expect(sectionsFor([])).toEqual([1, 2]);
    expect(sectionsFor(['somebody-else'])).toEqual([1, 2]);
    expect(personaGroup(['somebody-else', 'timekeeper'])).toBe('timekeeper');
  });

  it('takesTheOpenWeekFromFridayToThursday', () => {
    expect(openWeek('2026-11-19')).toEqual({ from: '2026-11-13', to: '2026-11-19' }); // a Thursday: the last day of the week
    expect(openWeek('2026-11-13')).toEqual({ from: '2026-11-13', to: '2026-11-19' }); // a Friday: the first day
    expect(openWeek('2026-11-16')).toEqual({ from: '2026-11-13', to: '2026-11-19' }); // a Monday
  });
});
