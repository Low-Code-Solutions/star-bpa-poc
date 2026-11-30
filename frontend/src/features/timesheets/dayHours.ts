import type { DigitalTimesheetLine } from '@/types/api';
import { DAILY_HOURS_LIMIT } from '@/utils/constants';

/** BPA-135: the pure rules of the Book hours day view. Display-only: the backend checks every rule again (ADR 0006). */
export const STEP = 0.5;
export const MAX_BOX = 24;
/** The line statuses a Supervisor can still change (BPA-50). */
export const EDITABLE_STATUSES = ['Draft', 'Returned'];

/** Hours as the screen writes them: 8, 0.5, 16.25 (no trailing zeros). */
export function plain(hours: number): string {
  return String(Number(hours.toFixed(2)));
}

export const showHours = (hours: number) => `${plain(hours)} h`;

/** The box after a press of + or −: steps of 0.5 h, never below 0 or above 24; 0 shows as an empty box. */
export function stepText(text: string, delta: number): string {
  const n = Math.max(0, Math.min(MAX_BOX, (Number(text) || 0) + delta));
  return n === 0 ? '' : plain(n);
}

/** The number of hours a box holds (empty or not a number is 0). */
export const hoursOf = (text: string): number => {
  const n = Number(text.trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const isOver = (total: number): boolean => total > DAILY_HOURS_LIMIT;

/** The format message of a box, or null when it is empty or fine: above 0 and at most 2 decimals (numeric(4,2)). */
export function boxMessage(text: string): string | null {
  const t = text.trim();
  if (t === '') {
    return null;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) {
    return 'Hours must be greater than 0';
  }
  const fraction = (t.split('.')[1] ?? '').replace(/0+$/, '');
  return fraction.length > 2 ? 'Hours can have at most 2 decimal places' : null;
}

export type SaveAction =
  | { kind: 'add'; timesheetId: string; phase: string; date: string; hours: number }
  | { kind: 'change'; timesheetId: string; phase: string; date: string; lineId: string; hours: number; decrease: boolean }
  | { kind: 'delete'; timesheetId: string; phase: string; date: string; lineId: string };

export type BoxState = {
  timesheetId: string;
  phase: string;
  date: string;
  text: string;
  line?: Pick<DigitalTimesheetLine, 'id' | 'hours' | 'status'>;
};

/**
 * What saving the boxes calls, from the existing line endpoints (plan BPA-135 section 3): a box with hours and no line adds one, a changed Draft or Returned line changes it, an emptied
 * (or 0) box deletes its line, an unchanged box and a Submitted or Approved line do nothing. Deletes and decreases come first, so the backend's daily-limit check does not refuse a swap.
 */
export function savePlan(boxes: BoxState[]): SaveAction[] {
  const first: SaveAction[] = [];
  const second: SaveAction[] = [];
  for (const b of boxes) {
    const locked = b.line !== undefined && !EDITABLE_STATUSES.includes(b.line.status);
    if (locked || boxMessage(b.text) !== null) {
      continue;
    }
    const hours = hoursOf(b.text);
    if (b.line === undefined) {
      if (hours > 0) {
        second.push({ kind: 'add', timesheetId: b.timesheetId, phase: b.phase, date: b.date, hours });
      }
    } else if (hours === 0) {
      first.push({ kind: 'delete', timesheetId: b.timesheetId, phase: b.phase, date: b.date, lineId: b.line.id });
    } else if (hours !== b.line.hours) {
      const decrease = hours < b.line.hours;
      (decrease ? first : second).push({
        kind: 'change',
        timesheetId: b.timesheetId,
        phase: b.phase,
        date: b.date,
        lineId: b.line.id,
        hours,
        decrease,
      });
    }
  }
  return [...first, ...second];
}
