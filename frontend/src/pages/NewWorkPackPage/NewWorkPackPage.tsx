import { PageHeader } from '@/components/common/PageHeader';
import { useTrail } from '@/features/navigation/TrailContext';
import { NewWorkPack } from '@/features/workpacks/components/NewWorkPack';
import type { Api } from '@/services/apiClient';

/** Work Packs › Create Work Pack (BPA-148): the screen the "Create Work Pack" pill opens, for the Time & Method Analyst. */
export function NewWorkPackPage({ api }: { api: Api }) {
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    { label: 'Create Work Pack', to: '/workpacks/new' },
  ]);
  return (
    <>
      <PageHeader title="Create Work Pack" subtitle="Saved as Draft; only your assigned projects can be chosen" icon="plus" />
      <NewWorkPack api={api} />
    </>
  );
}
