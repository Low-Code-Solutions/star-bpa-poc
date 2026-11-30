import { describe, expect, it } from 'vitest';
import { boxMessage, hoursOf, isOver, plain, savePlan, showHours, stepText } from './dayHours';

// BPA-135: the pure rules of the day view (the screen tests are in DayHoursView.test.tsx).
describe('dayHours', () => {
  it('stepsInHalfHoursAndStaysBetween0And24', () => {
    expect(stepText('', 0.5)).toBe('0.5');
    expect(stepText('0.5', 0.5)).toBe('1');
    expect(stepText('0.5', -0.5)).toBe('');
    expect(stepText('', -0.5)).toBe('');
    expect(stepText('24', 0.5)).toBe('24');
  });

  it('16IsNotOverAndSixteenPointFiveIs', () => {
    expect(isOver(16)).toBe(false);
    expect(isOver(16.5)).toBe(true);
    expect(isOver(8 + 8)).toBe(false);
  });

  it('showsHoursWithoutTrailingZeros', () => {
    expect(plain(8)).toBe('8');
    expect(plain(7.5)).toBe('7.5');
    expect(showHours(16.25)).toBe('16.25 h');
  });

  it('readsABoxAsHours', () => {
    expect(hoursOf('')).toBe(0);
    expect(hoursOf('abc')).toBe(0);
    expect(hoursOf(' 2.5 ')).toBe(2.5);
  });

  it('namesABadBox', () => {
    expect(boxMessage('')).toBeNull();
    expect(boxMessage('8')).toBeNull();
    expect(boxMessage('0')).toBe('Hours must be greater than 0');
    expect(boxMessage('-1')).toBe('Hours must be greater than 0');
    expect(boxMessage('2.555')).toBe('Hours can have at most 2 decimal places');
    expect(boxMessage('2.50')).toBeNull();
  });

  it('plansDeletesAndDecreasesBeforeAddsAndIncreases', () => {
    const plan = savePlan([
      { timesheetId: 's1', phase: 'Cutting', date: 'd', text: '12', line: { id: 'a', hours: 8, status: 'Draft' } }, // increase
      { timesheetId: 's2', phase: 'Cutting', date: 'd', text: '4', line: { id: 'b', hours: 8, status: 'Draft' } }, // decrease
      { timesheetId: 's3', phase: 'Welding', date: 'd', text: '', line: { id: 'c', hours: 6, status: 'Returned' } }, // delete
      { timesheetId: 's4', phase: 'Welding', date: 'd', text: '2.5' }, // add
      { timesheetId: 's5', phase: 'Welding', date: 'd', text: '8', line: { id: 'e', hours: 8, status: 'Draft' } }, // unchanged
      { timesheetId: 's6', phase: 'Welding', date: 'd', text: '3', line: { id: 'f', hours: 8, status: 'Submitted' } }, // locked
      { timesheetId: 's7', phase: 'Welding', date: 'd', text: '2.555' }, // bad format
    ]);

    expect(plan.map((a) => `${a.kind}:${a.timesheetId}`)).toEqual(['change:s2', 'delete:s3', 'change:s1', 'add:s4']);
  });
});
