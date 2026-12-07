import { HOURS_PER_WORKER_WEEK } from './progress';

/**
 * Required vs Available next week (BPA-118; docs/ui-prototype/02-Leadership-dashboard.html). Pure. EVERY rule is an ASSUMPTION of the prototype (plan question 3), one constant each:
 * the positions, the positions each phase calls for, "hours per week = estimate / planned weeks", the current phase from the earned share, and 60 h per Worker (progress.ts).
 * "Engineering" calls for no position here (the prototype's E&I is not a phase of the contract), so Electrician is always required 0.
 */
export const POSITIONS = ['Fitter', 'Pipe Fitter', 'Welder', 'Grinder', 'Blaster', 'Painter', 'Electrician'];
export const POSITIONS_BY_PHASE: Record<string, string[]> = {
  Cutting: ['Fitter', 'Grinder'],
  Welding: ['Fitter', 'Pipe Fitter', 'Welder', 'Grinder'],
  Finishing: ['Blaster', 'Painter'],
};

export type RvaWorkPack = {
  status: string;
  plannedStart?: string;
  plannedEnd?: string;
  estimatedHours: number;
  earnedHours: number;
  phases: string[];
};
export type NextWeek = { from: string; to: string; positions: { position: string; available: number; onLeave: number }[] };
export type RvaRow = { position: string; required: number; available: number; onLeave: number; gap: number; gapLabel: string };

const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function requiredVsAvailable({ workpacks, nextWeek }: { workpacks: RvaWorkPack[]; nextWeek: NextWeek }): RvaRow[] {
  const required: Record<string, number> = {};
  for (const w of workpacks) {
    const startsNextWeek =
      w.status === 'Released' && w.plannedStart !== undefined && w.plannedStart >= nextWeek.from && w.plannedStart <= nextWeek.to;
    if (!(w.status === 'In Progress' || startsNextWeek) || !w.plannedStart || !w.plannedEnd || w.phases.length === 0) {
      continue; // a Work Pack with no schedule, or not working next week, adds nothing
    }
    const weeks = Math.max(1, Math.ceil(((utc(w.plannedEnd) - utc(w.plannedStart)) / DAY + 1) / 7));
    const earnedPct = w.status === 'Released' || w.estimatedHours <= 0 ? 0 : (w.earnedHours / w.estimatedHours) * 100;
    const phase = w.phases[Math.min(w.phases.length - 1, Math.floor((earnedPct / 100) * w.phases.length))];
    const positions = POSITIONS_BY_PHASE[phase] ?? [];
    for (const p of positions) {
      required[p] = (required[p] ?? 0) + w.estimatedHours / weeks / positions.length / HOURS_PER_WORKER_WEEK;
    }
  }
  const crew = new Map(nextWeek.positions.map((p) => [p.position, p]));
  const names = [...POSITIONS, ...nextWeek.positions.map((p) => p.position).filter((p) => !POSITIONS.includes(p))];
  return names.map((position) => {
    const available = crew.get(position)?.available ?? 0;
    const need = Math.round(required[position] ?? 0);
    const gap = available - need;
    return {
      position,
      required: need,
      available,
      onLeave: crew.get(position)?.onLeave ?? 0,
      gap,
      gapLabel: gap < 0 ? `${-gap} short` : gap === 0 ? 'OK' : `+${gap}`,
    };
  });
}
