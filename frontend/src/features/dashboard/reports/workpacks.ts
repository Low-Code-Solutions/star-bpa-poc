/** Draft Work Pack readiness and the Work Pack status share by project (BPA-118; docs/ui-prototype/02-Leadership-dashboard.html). Pure; the readiness rule itself is the server's (the release check). */
import { PALETTE } from '@/styles/palette';

export type Readiness = {
  drafts: number;
  ready: number;
  waitingMaterials: number;
  waitingDrawing: number;
  waitingRevision: number;
};

export function readinessGroups(r: Readiness) {
  return {
    drafts: r.drafts,
    line: `${r.ready} of ${r.drafts} Draft Work Packs are ready to release`,
    barPct: r.drafts > 0 ? (r.ready / r.drafts) * 100 : 0,
    rows: [
      { label: 'Ready to release', count: r.ready, color: '#2e9a5e' },
      { label: 'Waiting for materials', count: r.waitingMaterials, color: '#b88a00' },
      { label: 'Waiting for drawing (IFC)', count: r.waitingDrawing, color: '#8e6cc9' },
      { label: 'Waiting for revision notice', count: r.waitingRevision, color: '#d64545' },
    ],
  };
}

export type StatusShareProject = {
  projectRef: string;
  name: string;
  deltaHours?: number;
  workpackStatus: { draft: number; released: number; inProgress: number; completed: number };
};
export type StatusSort = 'size' | 'draft' | 'done' | 'behind';
/** The prototype's labels, in its order. */
export const STATUS_SORTS: { value: StatusSort; label: string }[] = [
  { value: 'size', label: 'Most Work Packs' },
  { value: 'draft', label: 'Most Draft %' },
  { value: 'done', label: 'Least completed %' },
  { value: 'behind', label: 'Most behind plan' },
];
export const STATUS_COLORS: Record<string, string> = {
  Draft: '#b88a00',
  Released: PALETTE.blueMid,
  'In Progress': PALETTE.primary,
  Completed: '#2e9a5e',
};

/** One bar per project: its Work Packs by status as a share of its total; a project with none has total 0 and zero shares. Ties by name. */
export function statusShare(projects: StatusShareProject[], sort: StatusSort) {
  const rows = projects.map((p) => {
    const s = p.workpackStatus;
    const total = s.draft + s.released + s.inProgress + s.completed;
    const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);
    return {
      projectRef: p.projectRef,
      name: p.name,
      total,
      deltaHours: p.deltaHours,
      draftPct: pct(s.draft),
      completedPct: pct(s.completed),
      segments: [
        { label: 'Draft', count: s.draft, pct: pct(s.draft) },
        { label: 'Released', count: s.released, pct: pct(s.released) },
        { label: 'In Progress', count: s.inProgress, pct: pct(s.inProgress) },
        { label: 'Completed', count: s.completed, pct: pct(s.completed) },
      ],
    };
  });
  const empty = (r: (typeof rows)[number]) => r.total === 0; // a project with no Work Packs is always last
  const key = (r: (typeof rows)[number]) =>
    sort === 'size'
      ? -r.total
      : sort === 'draft'
        ? -r.draftPct
        : sort === 'done'
          ? r.completedPct
          : (r.deltaHours ?? Number.POSITIVE_INFINITY);
  return rows.sort(
    (a, b) =>
      Number(empty(a)) - Number(empty(b)) || (key(a) === key(b) ? 0 : key(a) < key(b) ? -1 : 1) || a.name.localeCompare(b.name),
  );
}
