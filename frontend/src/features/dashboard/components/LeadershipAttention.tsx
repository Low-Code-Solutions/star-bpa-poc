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
import { isoWeek } from '../reports/progress';
import { requiredVsAvailable } from '../reports/requiredVsAvailable';
import { DataDrawer } from './DataDrawer';
import { PALETTE } from '@/styles/palette';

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
      lastWeek: work.data.progress?.lastWeekEnding ? isoWeek(work.data.progress.lastWeekEnding) : undefined,
      signals: work.data.signals,
    };
    return needsAttention(input);
  }, [projects.data, sheets.data, work.data, rva, selected]);
  return { items, work, sheets, projects };
}

type Look = { sub: string; icon: string; tile: [string, string] };
/** The three groups of the prototype (docs/ui-prototype/02-Leadership-dashboard.html, GRP): the sub-line, the tile icon and the tile colours. */
const GROUPS: ({ name: AttentionGroup } & Look)[] = [
  {
    name: 'Delivery',
    sub: 'Progress, cost and people',
    icon: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    tile: [PALETTE.primaryTint, PALETTE.primaryDark],
  },
  {
    name: 'Approvals waiting',
    sub: 'Decisions held by a role',
    icon: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z',
    tile: ['#FFF4D6', '#8A6200'],
  },
  {
    name: 'Data and documents',
    sub: 'Corrections and documents to clear',
    icon: 'M6 2h9l5 5v15H6zM9 13h6M9 17h6',
    tile: ['#F2F4F7', PALETTE.text],
  },
];

/** The icon and the card name of each rule (the prototype's AI table); the name is the rule's label unless it reads differently on the card. */
const ITEM: Record<string, { icon: string; name?: string }> = {
  'Projects behind plan': { icon: 'M12 3l10 18H2zM12 10v4M12 17v.5', name: 'Behind plan' },
  'Hours waiting over 48 h': { icon: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2' },
  'Time sheets returned': { icon: 'M3 12a9 9 0 109-9M3 4v5h5' },
  'Cost variance > 15%': { icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2' },
  'Headcount gap next week': { icon: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 100-6M22 21a6 6 0 00-5-6' },
  'Open revision notices': { icon: 'M6 2h9l5 5v15H6zM9 13h8M9 17h8M9 9h3', name: 'Revision notices open' },
  'Progress retractions waiting': { icon: 'M3 17l6-6 4 4 8-8M21 7v6' },
  'Locked weeks reopened': { icon: 'M7 11V7a5 5 0 019.9-1M5 11h14v10H5z' },
  'FMS report rows not read': { icon: 'M6 2h9l5 5v15H6zM10 12l4 4M14 12l-4 4' },
};

function Glyph({ path, size, stroke = 'currentColor' }: { path: string; size: number; stroke?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

/**
 * 2 Needs attention, as the prototype draws it (BPA-148, Ahsan, 10 Dec 2026): the count of items next to the title, the business-value line, and three cards (Delivery, Approvals waiting, Data and
 * documents), each with a coloured icon tile, its sub-line and rows with an icon, the name, a High or Waiting pill, "department · first line of the detail" and the count. A row with a count opens its
 * side panel on the right (a dimmed page behind it; the panel's rows are the rule's facts); a group with none says so.
 */
export function LeadershipNeedsAttention() {
  const { items, work } = useAttention();
  const [open, setOpen] = useState<AttentionItem | null>(null);
  const shown = items?.filter((i) => i.count > 0).length;
  return (
    <SectionPanel
      id="h-attn"
      title="Needs attention"
      icon="alert"
      count={shown}
      note={
        <>
          <strong>Business value:</strong> Problems surface every week from approved data, not at month-end.
        </>
      }
    >
      <QueryStatus query={work} cards={1} />
      {items ? (
        <div className="attn-grid">
          {GROUPS.map((g) => {
            const hot = items.filter((i) => i.group === g.name && i.count > 0);
            return (
              <div key={g.name} className="attn-card" role="group" aria-label={g.name}>
                <div className="attn-card__head">
                  <span className="attn-card__tile" style={{ background: g.tile[0], color: g.tile[1] }} aria-hidden="true">
                    <Glyph path={g.icon} size={18} />
                  </span>
                  <span className="attn-card__titles">
                    <strong>{g.name}</strong>
                    <span className="section-panel__sub">{g.sub}</span>
                  </span>
                </div>
                {hot.map((i) => {
                  const look = ITEM[i.label];
                  return (
                    <button
                      key={i.label}
                      type="button"
                      className="attn-item"
                      aria-label={`${i.label}, ${i.count}`}
                      onClick={() => setOpen(i)}
                    >
                      <span className="attn-item__icon">
                        {look ? <Glyph path={look.icon} size={20} stroke={PALETTE.text} /> : null}
                      </span>
                      <span className="attn-item__body">
                        <span className="attn-item__name">
                          {look?.name ?? i.label} <span className={i.severe ? 'pill pill--bad' : 'pill pill--wait'}>{i.sev}</span>
                        </span>
                        <span className="attn-item__detail">{`${i.dept || 'All'} · ${i.detail.split(' · ')[0]}`}</span>
                      </span>
                      <strong className="attn-item__n">{i.count}</strong>
                    </button>
                  );
                })}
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
