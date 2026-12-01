import { useParams } from 'react-router';
import { WorkerDetail } from '@/features/dashboard/components/WorkerDetail';

/** BPA-133: the Worker detail at /manpower/:badgeNo. Thin: the feature component does the work. The route sits inside the Manpower module guard (plan Q5). */
export function WorkerDetailPage() {
  const { badgeNo = '' } = useParams();
  return <WorkerDetail badgeNo={badgeNo} />;
}
