import { describe, expect, it } from 'vitest';
import { readinessGroups, statusShare } from './workpacks';

const p = (projectRef: string, s: [number, number, number, number], deltaHours?: number) => ({
  projectRef,
  name: projectRef,
  deltaHours,
  workpackStatus: { draft: s[0], released: s[1], inProgress: s[2], completed: s[3] },
});

describe('Draft Work Pack readiness and the status share by project (BPA-118)', () => {
  it('BPA118_readinessReadsNOfMDraftWorkPacksAndTheFourGroupsAddUp', () => {
    const r = readinessGroups({ drafts: 6, ready: 2, waitingMaterials: 1, waitingDrawing: 2, waitingRevision: 1 });
    expect(r.line).toBe('2 of 6 Draft Work Packs are ready to release');
    expect(r.rows.map((x) => [x.label, x.count])).toEqual([
      ['Ready to release', 2],
      ['Waiting for materials', 1],
      ['Waiting for drawing (IFC)', 2],
      ['Waiting for revision notice', 1],
    ]);
    expect(r.rows.reduce((s, x) => s + x.count, 0)).toBe(r.drafts);
    expect(r.barPct).toBeCloseTo(33.3, 1);
  });

  it('BPA118_readinessWithNoDraftsShowsZeroOfZero', () => {
    const r = readinessGroups({ drafts: 0, ready: 0, waitingMaterials: 0, waitingDrawing: 0, waitingRevision: 0 });
    expect(r.line).toBe('0 of 0 Draft Work Packs are ready to release');
    expect(r.barPct).toBe(0);
  });

  it('BPA118_statusShareSortsBySizeDraftLeastCompletedAndMostBehind', () => {
    const rows = [p('A', [1, 1, 2, 1], -10), p('B', [4, 0, 0, 0], -50), p('C', [0, 0, 1, 9], 5), p('D', [0, 0, 0, 0])];
    const order = (sort: Parameters<typeof statusShare>[1]) => statusShare(rows, sort).map((x) => x.projectRef);
    expect(order('size')).toEqual(['C', 'A', 'B', 'D']);
    expect(order('draft')).toEqual(['B', 'A', 'C', 'D']);
    expect(order('done')).toEqual(['B', 'A', 'C', 'D']);
    expect(order('behind')).toEqual(['B', 'A', 'C', 'D']);
  });

  it('BPA118_aProjectWithNoWorkPacksShowsZeroShares', () => {
    const d = statusShare([p('D', [0, 0, 0, 0])], 'size')[0];
    expect(d.total).toBe(0);
    expect(d.segments.every((s) => s.pct === 0)).toBe(true);
  });

  it('BPA118_statusShareSegmentsAreSharesOfTheProjectsWorkPacks', () => {
    const a = statusShare([p('A', [1, 1, 2, 0])], 'size')[0];
    expect(a.segments.map((s) => [s.label, s.pct])).toEqual([
      ['Draft', 25],
      ['Released', 25],
      ['In Progress', 50],
      ['Completed', 0],
    ]);
  });
});
