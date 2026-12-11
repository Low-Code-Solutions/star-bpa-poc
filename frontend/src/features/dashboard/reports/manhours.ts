import { isoWeek } from './progress';

/** The figures of the Leadership Man-hours page (docs/ui-prototype/02-Leadership-dashboard.html): the weekly bars, the projects' overrun list and the phase cards. Pure. */
export type WeeklyIn = { weekEnding: string; locked: boolean; earnedHours?: number; actualHours: number };

export function weeklyBars(weekly: WeeklyIn[]) {
  const bars = weekly.map((w) => ({
    label: `W${String(isoWeek(w.weekEnding)).padStart(2, '0')}`,
    locked: w.locked,
    earned: w.earnedHours,
    actual: w.actualHours,
  }));
  const max = Math.max(1, ...bars.flatMap((b) => [b.earned ?? 0, b.actual]));
  return { bars, max };
}

export type ProjectIn = {
  projectRef: string;
  name: string;
  facilityType?: string;
  estimatedHours?: number;
  earnedPct?: number;
  actualHours?: number;
};
export type OverrunBy = 'Project' | 'Facility Type';
export type OverrunSort = 'Biggest overrun' | 'Largest estimate';
export const OVERRUN_BY: OverrunBy[] = ['Project', 'Facility Type'];
export const OVERRUN_SORTS: OverrunSort[] = ['Biggest overrun', 'Largest estimate'];

/** One row per project (or Facility Type): estimate, earned (the earned % of the estimate), actual to date and the overrun = actual - earned. A project with no estimate or no earned % is left out. */
export function overrunRows(projects: ProjectIn[], by: OverrunBy, sort: OverrunSort) {
  const groups = new Map<string, { label: string; ref?: string; estimated: number; earned: number; actual: number }>();
  for (const p of projects) {
    if (!p.estimatedHours || p.earnedPct === undefined) continue;
    const key = by === 'Project' ? p.projectRef : (p.facilityType ?? 'Not set');
    const g = groups.get(key) ?? {
      label: by === 'Project' ? p.name : key,
      ref: by === 'Project' ? p.projectRef : undefined,
      estimated: 0,
      earned: 0,
      actual: 0,
    };
    g.estimated += p.estimatedHours;
    g.earned += (p.earnedPct / 100) * p.estimatedHours;
    g.actual += p.actualHours ?? 0;
    groups.set(key, g);
  }
  const rows = [...groups.values()].map((g) => ({ ...g, overrun: g.actual - g.earned }));
  return rows.sort(
    (a, b) => (sort === 'Biggest overrun' ? b.overrun - a.overrun : b.estimated - a.estimated) || a.label.localeCompare(b.label),
  );
}

export type PhaseIn = {
  phase: string;
  estimatedHours: number;
  actualHours?: number;
  earnedHours?: number;
  planHours?: number;
  workpacks?: { draft: number; released: number; inProgress: number; completed: number };
  items?: { workpackNumber: string; projectRef: string; status: string; estimatedHours: number }[];
};

export function phaseCards(phases: PhaseIn[]) {
  return phases.map((p) => {
    const est = p.estimatedHours;
    const pct = (v?: number) => (est > 0 && v !== undefined ? Math.round((v / est) * 100) : undefined);
    const earnedPct = pct(p.earnedHours);
    const planPct = pct(p.planHours);
    const behind = earnedPct !== undefined && planPct !== undefined ? Math.max(0, planPct - earnedPct) : undefined;
    const vs =
      p.earnedHours && p.actualHours !== undefined
        ? Math.round(((p.actualHours - p.earnedHours) / p.earnedHours) * 100)
        : undefined;
    const w = p.workpacks ?? { draft: 0, released: 0, inProgress: 0, completed: 0 };
    return {
      phase: p.phase,
      estimated: est,
      earned: p.earnedHours,
      plan: p.planHours,
      actual: p.actualHours,
      earnedPct,
      planPct,
      behind,
      actualVsEarnedPct: vs,
      actualBar: est > 0 ? Math.min(100, ((p.actualHours ?? 0) / est) * 100) : 0,
      earnedBar: est > 0 ? Math.min(100, ((p.earnedHours ?? 0) / est) * 100) : 0,
      planBar: est > 0 ? Math.min(100, ((p.planHours ?? 0) / est) * 100) : 0,
      workpacks: w,
      items: p.items ?? [],
      workpackTotal: w.draft + w.released + w.inProgress + w.completed,
    };
  });
}
