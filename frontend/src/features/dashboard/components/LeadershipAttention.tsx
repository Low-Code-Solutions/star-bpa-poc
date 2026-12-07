import { useMemo, useState } from 'react';
import { SectionPanel } from '@/components/common/SectionPanel';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardFilters } from '../DashboardFilters';
import {
  useDashboardManpower,
  useDashboardProjects,
  useDashboardTimeSheets,
  useDashboardWork,
  useDashboardWorkPackHours,
} from '../hooks/useDashboardReads';
import { needsAttention, type AttentionGroup, type AttentionInput, type AttentionItem } from '../reports/attention';
import { requiredVsAvailable } from '../reports/requiredVsAvailable';
import { DataDrawer } from './DataDrawer';

const NONE = '';

/** Required vs Available next week from the Manpower and Work Pack hours reads; absent until both are read and the server named a crew (the `nextWeek` block). */
export function useRequiredVsAvailable() {
  const manpower = useDashboardManpower(NONE);
  const packs = useDashboardWorkPackHours(NONE);
  const nextWeek = manpower.data?.nextWeek;
  const rows = packs.data?.rows;
  return useMemo(
    () =>
      nextWeek && rows
        ? requiredVsAvailable({
            nextWeek,
            workpacks: rows.map((r) => ({
              status: r.status ?? '',
              plannedStart: r.plannedStart,
              plannedEnd: r.plannedEnd,
              estimatedHours: r.estimatedHours,
              earnedHours: r.earnedHours,
              phases: r.phases,
            })),
          })
        : undefined,
    [nextWeek, rows],
  );
}

/** The facts the nine rules read, from the real reads, scoped to the selected projects. */
export function useAttention() {
  const projects = useDashboardProjects();
  const sheets = useDashboardTimeSheets(NONE);
  const work = useDashboardWork(NONE);
  const rva = useRequiredVsAvailable();
  const { projects: selected } = useDashboardFilters();
  const items = useMemo<AttentionItem[] | undefined>(() => {
    if (!work.data?.signals || !sheets.data) {
      return undefined;
    }
    const input: AttentionInput = {
      projects: (projects.data?.rows ?? []).filter((p) => selected.includes(p.projectRef)),
      sheets: sheets.data.rows ?? [],
      cbs: work.data.signals.cbs,
      gaps: (rva ?? []).map((r) => ({ position: r.position, gap: r.gap, gapLabel: r.gapLabel })),
      signals: work.data.signals,
    };
    return needsAttention(input);
  }, [projects.data, sheets.data, work.data, rva, selected]);
  return { items, work, sheets, projects };
}

const GROUPS: { name: AttentionGroup; sub: string }[] = [
  { name: 'Delivery', sub: 'Progress, cost and people' },
  { name: 'Approvals waiting', sub: 'Decisions held by a role' },
  { name: 'Data and documents', sub: 'Corrections and documents to clear' },
];

/** 2 Needs attention: the nine rules in three groups; an item with a count opens its drawer, one with none says so and opens nothing (docs/ui-prototype/02-Leadership-dashboard.html). */
export function LeadershipNeedsAttention() {
  const { items, work } = useAttention();
  const [open, setOpen] = useState<AttentionItem | null>(null);
  return (
    <SectionPanel id="h-attn" title="Needs attention" icon="alert">
      <QueryStatus query={work} cards={1} />
      {items ? (
        <div className="attn-grid">
          {GROUPS.map((g) => {
            const mine = items.filter((i) => i.group === g.name);
            const hot = mine.filter((i) => i.count > 0);
            return (
              <div key={g.name} className="attn-card" role="group" aria-label={g.name}>
                <strong>{g.name}</strong>
                <span className="section-panel__sub">{g.sub}</span>
                {hot.map((i) => (
                  <button key={i.label} type="button" className="attn-item" onClick={() => setOpen(i)}>
                    <span className="attn-item__name">
                      {i.label} <span className={i.severe ? 'pill pill--bad' : 'pill'}>{i.sev}</span>
                    </span>
                    <span className="attn-item__detail">{`${i.dept} · ${i.detail}`}</span>
                    <strong className="attn-item__n">{i.count}</strong>
                  </button>
                ))}
                {hot.length === 0 ? <span className="attn-none">Nothing needs attention</span> : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {open ? <DataDrawer kicker="Needs attention" data={open.drawer} onClose={() => setOpen(null)} /> : null}
    </SectionPanel>
  );
}
