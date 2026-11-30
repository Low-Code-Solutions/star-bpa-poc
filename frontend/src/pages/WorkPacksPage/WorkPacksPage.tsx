import { PageHeader } from '@/components/common/PageHeader';
import { useTrail } from '@/features/navigation/TrailContext';
import { WorkPackList } from '@/features/workpacks';
import type { Api } from '@/services/apiClient';

/**
 * BPA-72: the Work Packs list, read only. BPA-126: the template's page header ("Your assigned projects only" for every persona, because the backend limits the list to the user's
 * projects since BPA-79) and the breadcrumb. Thin: the feature does the work.
 */
export function WorkPacksPage({ api }: { api: Api }) {
  useTrail([{ label: 'Work Packs', to: '/workpacks' }]);
  return (
    <>
      <PageHeader title="Work Packs" subtitle="Your assigned projects only" icon="wp" />
      <WorkPackList api={api} />
    </>
  );
}
