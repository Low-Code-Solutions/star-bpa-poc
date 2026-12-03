import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { QueryStatus } from '@/components/common/StateView';
import { useTrail } from '@/features/navigation/TrailContext';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import { useWorkPackPrints } from '@/features/workpacks/hooks/useWorkPackPrints';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';

const EMPTY = '–';
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

/**
 * Work Packs › Print Work Packs (BPA-134; the template's "Print Work Packs" list, an action of the Work Packs page for the Time & Method Analyst). The scheduled Work Packs (the ones
 * that have a stored print: ASSUMPTION, the print is stored a moment after scheduling) with the action "Print", and the Released Work Packs that are not scheduled with "Not scheduled ·
 * no print yet" and no action, as the template draws them. BPA-146: a search ("Search scheduled Work Packs", any cell), a printer icon action per row and a pager of ten. The backend's group rules
 * are the real check (ADR 0004).
 */
export function PrintListPage({ api }: { api: Api }) {
  const list = useWorkPackList(api, {});
  const { prints, query: printsQuery } = useWorkPackPrints(api);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    { label: 'Print Work Packs', to: '/workpacks/print' },
  ]);

  const rowsOf = (): ListRow[] => {
    const known = new Map((list.data ?? []).map((w) => [w.workpackNumber, w]));
    const printed = new Set((prints ?? []).map((p) => p.workpackNumber));
    const scheduled: ListRow[] = (prints ?? []).map((p) => ({
      key: p.workpackNumber,
      cells: [
        p.workpackNumber,
        known.get(p.workpackNumber)?.projectRef ?? EMPTY,
        p.plannedStartDate ? showDate(p.plannedStartDate) : EMPTY,
        known.get(p.workpackNumber)?.status ?? 'Scheduled',
      ],
      action: (
        <Link
          className="row-action row-action--icon"
          to={`/workpacks/print/${p.workpackNumber}`}
          aria-label={`Print ${p.workpackNumber}`}
          title="Print"
        >
          <Icon name="print" size={18} strokeWidth={1.8} />
        </Link>
      ),
    }));
    const unscheduled: ListRow[] = (list.data ?? [])
      .filter((w) => w.status === 'Released' && !printed.has(w.workpackNumber))
      .map((w) => ({
        key: w.workpackNumber,
        cells: [
          w.workpackNumber,
          w.projectRef,
          EMPTY,
          <span key="s" className="list-table__warn">
            Not scheduled · no print yet
          </span>,
        ],
      }));
    return [...scheduled, ...unscheduled];
  };

  // the search matches the text of any cell of a row (a cell that holds an element is read from its props)
  const textOf = (row: ListRow) =>
    row.cells
      .map((c) => (typeof c === 'string' ? c : ((c as { props?: { children?: unknown } })?.props?.children ?? '')))
      .join(' ')
      .toLowerCase();
  const all = rowsOf();
  const q = search.trim().toLowerCase();
  const matching = q ? all.filter((r) => textOf(r).includes(q)) : all;
  const at = Math.min(page, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1));
  const ready = list.data && prints && !list.isError && !printsQuery.isError;
  return (
    <>
      <PageHeader title="Print Work Packs" subtitle="Scheduled Work Packs can be printed" icon="wp" />
      <QueryStatus query={list} isFailed={(d) => d === null} />
      <QueryStatus query={printsQuery} isFailed={(d) => d === null} />
      {ready ? (
        <>
          <div className="list-tools">
            <input
              type="search"
              className="list-tools__search"
              aria-label="Search scheduled Work Packs"
              placeholder="Search scheduled Work Packs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <ListTable
            label="Print Work Packs"
            columns={['Work Pack', 'Project', 'Start', 'Status']}
            rows={matching.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE)}
            empty={NOTHING}
          />
          <Pager page={at} total={matching.length} onChange={setPage} />
          <p className="list-note">
            A print is generated once a Work Pack is scheduled; storing it opens the Work Pack for assignment files.
          </p>
        </>
      ) : null}
    </>
  );
}
