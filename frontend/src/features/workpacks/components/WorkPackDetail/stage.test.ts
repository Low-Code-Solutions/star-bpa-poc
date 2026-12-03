import { describe, expect, it } from 'vitest';
import { assignmentWord, stageOf } from './stage';

// BPA-146 CP7 (rows H4, H5, J3): the Stage text and the Assignment word of the Work Pack detail, as docs/ui-prototype writes them. Derived from what the detail read holds (status, planned start,
// assignment state, whether a print exists). ASSUMPTION texts are marked in stage.ts; "Confirmed · waiting for release sign-off" is not derivable (a confirmed Work Pack is still Draft in the read).
const summary = (
  over: Partial<{
    status: string;
    plannedStartDate: string | null;
    assignmentState: string | null;
    approvedPct: number | null;
  }> = {},
) => ({
  status: 'Draft',
  plannedStartDate: null,
  assignmentState: null,
  approvedPct: null,
  ...over,
});

describe('BPA-146 Stage of a Work Pack', () => {
  it.each([
    ['Draft', summary(), false, 'Draft · to confirm'],
    ['Released, not scheduled', summary({ status: 'Released' }), false, 'Released · to schedule'],
    [
      'Released, scheduled and printed, no file',
      summary({ status: 'Released', plannedStartDate: '2026-11-03', assignmentState: 'AwaitingFile' }),
      true,
      'Released · scheduled and printed · waiting for assignment file',
    ],
    [
      'Released, scheduled and printed, no state',
      summary({ status: 'Released', plannedStartDate: '2026-11-03' }),
      true,
      'Released · scheduled and printed · waiting for assignment file',
    ],
    [
      'Released, scheduled, print not stored yet',
      summary({ status: 'Released', plannedStartDate: '2026-11-03' }),
      false,
      'Released · scheduled · print pending',
    ],
    [
      'Released, assigning',
      summary({ status: 'Released', plannedStartDate: '2026-11-03', assignmentState: 'Assigning' }),
      true,
      'Released · assigning Workers',
    ],
    [
      'Released, replacing',
      summary({ status: 'Released', plannedStartDate: '2026-11-03', assignmentState: 'Replacing' }),
      true,
      'Released · replacing a Worker',
    ],
    [
      'In Progress',
      summary({ status: 'In Progress', plannedStartDate: '2026-11-03', assignmentState: 'Assigned' }),
      true,
      'In Progress · Workers assigned · hours being booked',
    ],
    ['Completed at 100', summary({ status: 'Completed', approvedPct: 100 }), true, 'Completed · approved at 100%'],
    ['Completed, no percentage', summary({ status: 'Completed' }), true, 'Completed'],
  ])('BPA146_stage_%s', (_name, s, printed, text) => {
    expect(stageOf(s, printed)).toBe(text);
  });
});

describe('BPA-146 Assignment word of a Work Pack', () => {
  it.each([
    ['Assigned', 'Assigned'],
    ['AwaitingFile', 'Awaiting file'],
    ['Assigning', 'Assigning'],
    ['Replacing', 'Replacing'],
    [null, '–'],
    [undefined, '–'],
  ])('BPA146_assignmentWord_%s', (state, word) => {
    expect(assignmentWord(state)).toBe(word);
  });
});
