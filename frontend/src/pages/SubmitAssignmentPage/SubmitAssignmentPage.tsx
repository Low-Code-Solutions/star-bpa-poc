import { useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { SubmitWorkerAssignment } from '@/features/assignment-files/components/SubmitWorkerAssignment';
import { useTrail } from '@/features/navigation/TrailContext';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import { AccessDenied } from '@/pages/AccessDenied';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';

/** My tasks › Submit Worker assignment (BPA-148, Ahsan, 13 Dec 2026): the Production Team's page for the Work Packs that wait for an assignment file. The backend's 403 is the real check (ADR 0004). */
export function SubmitAssignmentPage({ api }: { api: Api }) {
  const { workpackNumber = '' } = useParams();
  const { me } = useAuth();
  const navigate = useNavigate();
  const detail = useWorkPack(api, workpackNumber).data;
  const summary = detail && 'detail' in detail ? detail.detail.summary : undefined;
  useTrail([
    { label: 'My tasks', to: '/tasks' },
    { label: 'Submit Worker assignment', to: `/tasks/assignment/${workpackNumber}` },
  ]);
  if (!me?.groups.includes('production-team')) {
    return <AccessDenied />;
  }
  const sub = [
    workpackNumber,
    summary?.projectName,
    summary?.plannedStartDate ? `start ${showDate(summary.plannedStartDate)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <PageHeader title="Submit Worker assignment" subtitle={sub} icon="tasks" />
      <SubmitWorkerAssignment api={api} workpackNumber={workpackNumber} onCancel={() => navigate('/tasks')} />
    </>
  );
}
