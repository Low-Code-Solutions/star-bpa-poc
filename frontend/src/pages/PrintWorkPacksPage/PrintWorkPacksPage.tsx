import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { PageHeader } from '@/components/common/PageHeader';
import { QueryState } from '@/components/common/StateView';
import { useTrail } from '@/features/navigation/TrailContext';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';

/**
 * Work Packs › Print Work Packs (BPA-148; docs/ui-prototype/10-Persona-PPC-tma.html, "Scheduled Work Packs can be printed"): the scheduled Work Packs that are not Completed, with the planned start and an icon that
 * opens the Work Pack on its Print tab (where the print is generated and read; BPA-146). ASSUMPTION: the prototype's rows (scheduled, not Completed). Read only.
 */
export function PrintWorkPacksPage({ api }: { api: Api }) {
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    { label: 'Print Work Packs', to: '/workpacks/print' },
  ]);
  const read = useWorkPackList(api, {});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const q = search.trim().toLowerCase();
  const rows = (read.data ?? []).filter(
    (r) =>
      r.plannedStartDate &&
      r.status !== 'Completed' &&
      (!q || [r.workpackNumber, r.projectRef, r.projectName ?? '', r.status].some((c) => c.toLowerCase().includes(q))),
  );
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  return (
    <>
      <PageHeader title="Print Work Packs" subtitle="Scheduled Work Packs can be printed" icon="print" />
      <section aria-label="Scheduled Work Packs" className="work-pack-list">
        <div className="list-tools">
          <input
            type="search"
            className="list-tools__search"
            aria-label="Search scheduled Work Packs"
            placeholder="Search Work Packs"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <QueryState query={read} isFailed={(d) => d === null} isEmpty={() => false}>
          {() => (
            <>
              <ListTable
                label="Scheduled Work Packs"
                empty="No scheduled Work Packs to print."
                columns={['Work Pack', 'Project', 'Start', 'Status']}
                rows={shown.map((r) => ({
                  key: r.workpackNumber,
                  cells: [
                    <strong key="n">{r.workpackNumber}</strong>,
                    r.projectName ?? r.projectRef,
                    showDate(r.plannedStartDate ?? undefined),
                    r.status,
                  ],
                  action: (
                    <Link
                      className="row-action row-action--icon"
                      to={`/workpacks/${r.workpackNumber}`}
                      state={{ tab: 'Print', from: '/workpacks/print' }}
                      aria-label={`Print ${r.workpackNumber}`}
                      title="Print"
                    >
                      <Icon name="print" size={18} strokeWidth={1.8} />
                    </Link>
                  ),
                }))}
              />
              <Pager page={at} total={rows.length} onChange={setPage} />
            </>
          )}
        </QueryState>
      </section>
    </>
  );
}
