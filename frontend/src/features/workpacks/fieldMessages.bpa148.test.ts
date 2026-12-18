import { describe, expect, it } from 'vitest';
import { fieldMessages } from './fieldMessages';
import type { CreateWorkPackForm } from './workpacks.types';

const form = (completionDate: string): CreateWorkPackForm => ({
  activityRef: 'A-2301',
  drawingRef: 'DWG-118',
  departmentRef: 'Fabrication',
  completionDate,
  phases: [{ phase: 'Cutting', manhours: '10' }],
  materials: [{ materialRef: 'MAT-PIPE-06', phase: 'Cutting' }],
});
const baseline = { start: '2026-12-01', end: '2027-01-31' };

describe('BPA148 Date to complete and the project baseline', () => {
  it('BPA148_aDateAfterTheBaselineEndIsRefused', () => {
    expect(fieldMessages(form('2027-02-15'), '2026-12-18', baseline)).toEqual([
      'Date to complete cannot be after the project baseline end (31 Jan 2027)',
    ]);
  });
  it('BPA148_aDateBeforeTheBaselineStartIsRefused', () => {
    expect(fieldMessages(form('2026-11-20'), undefined, baseline)).toEqual([
      'Date to complete cannot be before the project baseline start (01 Dec 2026)',
    ]);
  });
  it('BPA148_aDateInsideTheBaselineOrWithoutOneIsAccepted', () => {
    expect(fieldMessages(form('2027-01-31'), '2026-12-18', baseline)).toEqual([]);
    expect(fieldMessages(form('2030-01-01'), '2026-12-18', { start: null, end: null })).toEqual([]);
    expect(fieldMessages(form('2030-01-01'), '2026-12-18')).toEqual([]);
  });
});
