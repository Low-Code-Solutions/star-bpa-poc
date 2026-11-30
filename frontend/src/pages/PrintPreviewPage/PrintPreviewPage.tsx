import { useParams } from 'react-router';
import { WorkPackPrintPreview } from '@/features/workpacks';
import type { Api } from '@/services/apiClient';

/** BPA-134: Work Packs › Print Work Packs › Work Pack print. Thin: the feature does the work. */
export function PrintPreviewPage({ api }: { api: Api }) {
  const { workpackNumber = '' } = useParams();
  return <WorkPackPrintPreview api={api} workpackNumber={workpackNumber} />;
}
