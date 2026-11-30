import { PageHeader } from '@/components/common/PageHeader';
import { useTrail } from '@/features/navigation/TrailContext';
import { UserProjects } from '@/features/user-projects';
import type { Api } from '@/services/apiClient';

/**
 * BPA-76: which projects each user may see, for the PPC Team. BPA-126: it is the "Project assignments" action of the Projects page (/projects/assignments; the old /users route and
 * the "Users and projects" menu item are gone, U-D88), routed under the sub-page guard for the ppc-team (the backend's 403 is the real check, ADR 0017).
 */
export function UsersPage({ api }: { api: Api }) {
  useTrail([
    { label: 'Projects', to: '/projects' },
    { label: 'Project assignments', to: '/projects/assignments' },
  ]);
  return (
    <>
      <PageHeader title="Project assignments" icon="user" />
      <UserProjects api={api} />
    </>
  );
}
