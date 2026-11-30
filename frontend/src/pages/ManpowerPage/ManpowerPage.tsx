import { ListTable } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { useTrail } from '@/features/navigation/TrailContext';

/** The template's empty text of a list (03-Personas-all.html :341). */
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

/**
 * Manpower (BPA-126): the template's header and columns. No endpoint lists Workers across Work Packs yet (docs/ui-screen-map.md C20), so the list is empty until the dashboard and Worker
 * stories (BPA-127, BPA-133, BPA-136) give it data; BPA-137 replaces the empty text. The group guard of the route hides the page; the backend's 403 is the real check.
 */
export function ManpowerPage() {
  useTrail([{ label: 'Manpower', to: '/manpower' }]);
  return (
    <>
      <PageHeader title="Manpower" subtitle="Workers who booked hours on your Work Packs in the selected dates" icon="user" />
      <ListTable
        label="Manpower"
        columns={['Badge No.', 'Worker', 'Position', 'Type', 'Work Packs', 'Hours', 'Leave']}
        rows={[]}
        empty={NOTHING}
      />
    </>
  );
}
