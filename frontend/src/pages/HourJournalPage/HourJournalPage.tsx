import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusPill } from '@/components/common/StatusPill';
import { QueryState } from '@/components/common/StateView';
import { useTrail } from '@/features/navigation/TrailContext';
import { useHourJournals } from '@/features/workpacks/hooks/useHourJournals';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';

const hours = (n: number) => `${new Intl.NumberFormat('en-US').format(Math.round(n))} h`;

/**
 * Man-hours › Hour Journal (BPA-148; docs/ui-prototype/03-Personas-all.html, the PPC Team's "Hour Journal": "Project Hour Journal Headers and Lines, one Line per assigned Worker"): a row per Work Pack with
 * the Header's estimate, whether the Header is still open or locked at release, how many Lines (Workers) it has and the status, and an icon that opens the Work Pack. Read only, from the backend
 * (GET /api/v1/hour-journals); the project shows its name from the Work Pack list the user already reads. ASSUMPTION: "Open · follows corrections" is a Header that is not locked yet (a Draft).
 */
export function HourJournalPage({ api }: { api: Api }) {
  useTrail([
    { label: 'Man-hours', to: '/man-hours' },
    { label: 'Hour Journal', to: '/man-hours/hour-journal' },
  ]);
  const read = useHourJournals(api);
  const names = useWorkPackList(api, {});
  const projectName = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of Array.isArray(names.data) ? names.data : []) if (w.projectName) m.set(w.projectRef, w.projectName);
    return m;
  }, [names.data]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const q = search.trim().toLowerCase();
  const rows = (read.data ?? []).filter(
    (r) =>
      !q ||
      [r.workpackNumber, r.projectRef, projectName.get(r.projectRef) ?? '', r.status].some((c) => c.toLowerCase().includes(q)),
  );
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  return (
    <>
      <PageHeader
        title="Hour Journal"
        subtitle="Project Hour Journal Headers and Lines, one Line per assigned Worker"
        icon="book"
      />
      <section aria-label="Hour Journal" className="work-pack-list">
        <div className="list-tools">
          <input
            type="search"
            className="list-tools__search"
            aria-label="Search Hour Journal"
            placeholder="Search Work Packs"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <QueryState query={read} isFailed={() => false} isEmpty={() => false}>
          {() => (
            <>
              <ListTable
                label="Hour Journal"
                empty="No Hour Journal Headers in your projects."
                columns={['Work Pack', 'Project', 'Estimated', 'Header', 'Lines', 'Status']}
                rows={shown.map((r) => ({
                  key: r.workpackNumber,
                  cells: [
                    <strong key="n">{r.workpackNumber}</strong>,
                    projectName.get(r.projectRef) ?? r.projectRef,
                    hours(r.estimatedManhours),
                    r.locked ? (
                      'Locked at release'
                    ) : (
                      <span key="h" className="status-pill status-pill--draft">
                        Open · follows corrections
                      </span>
                    ),
                    r.lineCount > 0 ? `${r.lineCount} ${r.lineCount === 1 ? 'Worker' : 'Workers'}` : '—',
                    <StatusPill key="s" status={r.status} />,
                  ],
                  action: (
                    <Link
                      className="row-action row-action--icon"
                      to={`/workpacks/${r.workpackNumber}`}
                      aria-label={`Open ${r.workpackNumber}`}
                      title="Open"
                    >
                      <Icon name="eye" size={18} strokeWidth={1.8} />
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
