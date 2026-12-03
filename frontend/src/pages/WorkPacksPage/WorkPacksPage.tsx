import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { ToolPill } from '@/components/common/ToolPill';
import { useAuth } from '@/context/AuthContext';
import { canOpenSubPage, canStartWorkPack } from '@/features/navigation/navigation';
import { useTrail } from '@/features/navigation/TrailContext';
import { StartWorkPack, WorkPackList } from '@/features/workpacks';
import { visibleWorkPacks } from '@/features/workpacks/components/WorkPackList/WorkPackList';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';

/**
 * BPA-72: the Work Packs list, read only. BPA-126: the template's page header and breadcrumb. BPA-146: the subtitle counts the Work Packs of the user's projects ("Your assigned projects only · N
 * Work Packs"; the backend limits the list since BPA-79) and the tool pills of the prototype stand at the right: "Create Work Pack" (the Time & Method Analyst's Start control: a project, then Start;
 * the process starts and the Create task opens on My tasks) "Schedule" and "Worker assignments" (the Production Team's page for the assignment file), each only for the persona that may open it. There is no "Print Work Packs" tool: the print is a tab of the Work Pack detail.
 */
export function WorkPacksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const groups = me?.groups ?? [];
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  useTrail([{ label: 'Work Packs', to: '/workpacks' }]);
  const read = useWorkPackList(api, {});
  const subtitle =
    read.data == null
      ? 'Your assigned projects only'
      : `Your assigned projects only · ${visibleWorkPacks(read.data, groups).length} Work Packs`;
  const pills = (
    <>
      {canStartWorkPack(groups) ? <ToolPill icon="plus" label="Create Work Pack" onClick={() => setCreating((c) => !c)} /> : null}
      {canOpenSubPage(groups, 'workerAssignments') ? (
        <ToolPill icon="upload" label="Worker assignments" to="/workpacks/assignments" />
      ) : null}
      {canOpenSubPage(groups, 'schedule') ? <ToolPill icon="calendar" label="Schedule" to="/workpacks/schedule" /> : null}
    </>
  );
  return (
    <>
      <PageHeader title="Work Packs" subtitle={subtitle} icon="wp" actions={pills} />
      {creating && canStartWorkPack(groups) ? (
        <StartWorkPack api={api} onStart={(startProject) => navigate('/tasks', { state: { startProject } })} />
      ) : null}
      <WorkPackList api={api} groups={groups} />
    </>
  );
}
