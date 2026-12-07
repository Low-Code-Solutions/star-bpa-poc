import { isoWeek } from './progress';

/**
 * The three lines of the Leadership notifications drawer (BPA-118, plan question 8): derived from the signals and the last Locked week; no notification row exists for leadership (ADR 0005).
 * A line whose count is zero is not shown. The wording is the prototype's, except the third: "Week N locked" does not claim every In Progress project (nothing here says so).
 */
export type Notice = { when: string; text: string };

export function notices({
  waitingOver48,
  reopened,
  lastWeekEnding,
  today,
}: {
  waitingOver48: number;
  reopened: { weekEnding: string; reopenedAt: string }[];
  lastWeekEnding?: string;
  today: string;
}): Notice[] {
  const out: Notice[] = [];
  if (waitingOver48 > 0) {
    out.push({ when: today, text: `${waitingOver48} time sheets waited more than 48 h; approvers reminded` });
  }
  if (reopened.length > 0) {
    const latest = reopened.map((r) => r.reopenedAt.slice(0, 10)).reduce((a, b) => (a > b ? a : b));
    out.push({ when: latest, text: `${reopened.length} locked weeks reopened by Project Managers` });
  }
  if (lastWeekEnding) {
    out.push({ when: lastWeekEnding, text: `Week ${isoWeek(lastWeekEnding)} locked` });
  }
  return out;
}
