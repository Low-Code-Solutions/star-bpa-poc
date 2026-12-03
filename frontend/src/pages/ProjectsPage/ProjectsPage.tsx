import { PageHeader } from '@/components/common/PageHeader';
import { ToolPill } from '@/components/common/ToolPill';
import { useAuth } from '@/context/AuthContext';
import { useTrail } from '@/features/navigation/TrailContext';
import { ProjectMasterData, useMyProjects } from '@/features/projects';
import { LeadershipProjectList } from '@/features/dashboard/components/LeadershipProjectList';
import { canOpenSubPage, isLeadership } from '@/features/navigation/navigation';
import type { Api } from '@/services/apiClient';

/**
 * BPA-77: Projects and master data for every persona (the backend limits it to the user's own projects, ADR 0017). BPA-126: the template's "Projects" header, "Projects assigned to
 * you by the PPC Team · <n> projects", the breadcrumb, and for the PPC Team the action "Project assignments" (the old "Users and projects" menu item, U-D88), a tool pill since BPA-146.
 */
export function ProjectsPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const projects = useMyProjects(api);
  useTrail([{ label: 'Projects', to: '/projects' }]);
  const count = projects.data ? projects.data.length : null;
  const subtitle = [
    'Projects assigned to you by the PPC Team',
    count === null ? null : `${count} ${count === 1 ? 'project' : 'projects'}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={subtitle}
        icon="folder"
        actions={
          canOpenSubPage(me?.groups ?? [], 'assignments') ? (
            <ToolPill icon="user" label="Project assignments" to="/projects/assignments" />
          ) : undefined
        }
      />
      {isLeadership(me?.groups ?? []) ? <LeadershipProjectList /> : <ProjectMasterData api={api} />}
    </>
  );
}
