import { Outlet } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import { canOpenModule, canOpenSubPage, type ModuleKey } from '@/features/navigation/navigation';
import { AccessDenied } from '@/pages/AccessDenied';

/**
 * A page of a module (Work Packs, Time sheets, Manpower, Man-hours, Projects) or a sub-page (Schedule, Project assignments), for the personas whose menu has it (BPA-126). Anyone
 * else gets "You don't have access to this page" instead of a blank page. It only hides pages: the backend's 403 is the real check (ADR 0004, ADR 0017).
 */
export function ModuleRoute({
  module,
  subPage,
}: {
  module?: ModuleKey;
  subPage?: 'schedule' | 'assignments' | 'workerAssignments' | 'project';
}) {
  const { me } = useAuth();
  const groups = me?.groups ?? [];
  const allowed = subPage ? canOpenSubPage(groups, subPage) : module ? canOpenModule(groups, module) : false;
  return allowed ? <Outlet /> : <AccessDenied />;
}
