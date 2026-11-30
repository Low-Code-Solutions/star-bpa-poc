import { Link } from 'react-router';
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
 * no print yet" and no action, as the template draws them. The backend's group rules are the real check (ADR 0004).
 */
export function PrintListPage({ api }: { api: Api }) {
  const list = useWorkPackList(api, {});
  const { prints, query: printsQuery } = useWorkPackPrints(api);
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
        <Link key="print" to={`/workpacks/print/${p.workpackNumber}`}>
          Print
        </Link>,
      ],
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
          '',
        ],
      }));
    return [...scheduled, ...unscheduled];
  };

  const ready = list.data && prints && !list.isError && !printsQuery.isError;
  return (
    <>
      <PageHeader title="Print Work Packs" subtitle="Scheduled Work Packs can be printed" icon="wp" />
      <QueryStatus query={list} isFailed={(d) => d === null} />
      <QueryStatus query={printsQuery} isFailed={(d) => d === null} />
      {ready ? (
        <>
          <ListTable
            label="Print Work Packs"
            columns={['Work Pack', 'Project', 'Start', 'Status']}
            rows={rowsOf()}
            empty={NOTHING}
          />
          <p className="list-note">
            A print is generated once a Work Pack is scheduled; storing it opens the Work Pack for assignment files.
          </p>
        </>
      ) : null}
    </>
  );
}
