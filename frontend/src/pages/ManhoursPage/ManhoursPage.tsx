import { ListTable } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { useTrail } from '@/features/navigation/TrailContext';

/** The template's empty text of a list (03-Personas-all.html :341). */
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

/**
 * Man-hours (BPA-126): the template's header and columns. No endpoint gives man-hours per Work Pack yet (only per activity: GET /api/v1/progress-periods/{w}/earned-manhours;
 * docs/ui-screen-map.md C20), so the list is empty until BPA-136 gives the page its sections and rows; BPA-137 replaces the empty text.
 */
export function ManhoursPage() {
  useTrail([{ label: 'Man-hours', to: '/man-hours' }]);
  return (
    <>
      <PageHeader title="Man-hours" subtitle="Estimated, earned and approved actual hours per Work Pack" icon="chart" />
      <ListTable
        label="Man-hours"
        columns={['Work Pack', 'Project', 'Phases', 'Estimated', 'Earned', 'Actual', 'Difference']}
        rows={[]}
        empty={NOTHING}
      />
    </>
  );
}
