import { Route, Routes } from 'react-router';
import { MainLayout } from '@/layouts/MainLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { ManhoursPage } from '@/pages/ManhoursPage';
import { MessagesPage } from '@/pages/MessagesPage';
import { TasksPendingPage } from '@/pages/TasksPendingPage';
import { ManpowerPage } from '@/pages/ManpowerPage';
import { MyTasksPage } from '@/pages/MyTasksPage';
import { ProjectDetailPage } from '@/pages/ProjectDetailPage';
import { ProjectsPage } from '@/pages/ProjectsPage';
import { SchedulePage } from '@/pages/SchedulePage';
import { TimesheetDetailPage } from '@/pages/TimesheetDetailPage';
import { TimesheetsPage } from '@/pages/TimesheetsPage';
import { UsersPage } from '@/pages/UsersPage';
import { WorkerDetailPage } from '@/pages/WorkerDetailPage';
import { WorkPackDetailPage } from '@/pages/WorkPackDetailPage';
import { SubmitAssignmentPage } from '@/pages/SubmitAssignmentPage';
import { FmsFilesPage } from '@/pages/FmsFilesPage';
import { HourJournalPage } from '@/pages/HourJournalPage';
import { NewWorkPackPage } from '@/pages/NewWorkPackPage';
import { PrintWorkPacksPage } from '@/pages/PrintWorkPacksPage';
import { WorkPacksPage } from '@/pages/WorkPacksPage';
import type { Api } from '@/services/apiClient';
import { ModuleRoute } from './ModuleRoute';
import { ProtectedRoute } from './ProtectedRoute';

/**
 * App-level routes (ADR 0017). Every URL renders the portal and keeps its URL, as before routing (no redirect). Task screens open in place from the task lists; per-task URLs are
 * not built (decision 27 Nov 2026). BPA-126: the pages of a module the persona does not have (Time sheets, Manpower, Man-hours) and the sub-pages (Schedule, Project assignments) are
 * wrapped in <ModuleRoute>, which shows "You don't have access to this page". BPA-145 (Ahsan, 9 Dec 2026): the Work Packs list is wrapped too, for the personas whose menu has Work Packs; the detail and Projects stay readable by every persona (BPA-73, BPA-77: the
 * backend limits them to the user's projects); the menu only hides the items. The guard hides pages, the backend's 403 is the real check (ADR 0004).
 */
export function AppRoutes({ api }: { api: Api }) {
  return (
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout api={api} />}>
          <Route index element={<DashboardPage api={api} />} />
          <Route path="tasks" element={<MyTasksPage api={api} />} />
          <Route path="tasks/assignment/:workpackNumber" element={<SubmitAssignmentPage api={api} />} />
          <Route path="tasks-pending" element={<TasksPendingPage />} />
          <Route element={<ModuleRoute chat />}>
            <Route path="messages" element={<MessagesPage api={api} />} />
            <Route path="messages/direct/:peer" element={<MessagesPage api={api} />} />
            <Route path="messages/workpacks/:workpackNumber" element={<MessagesPage api={api} />} />
          </Route>
          <Route element={<ModuleRoute module="wps" />}>
            <Route path="workpacks" element={<WorkPacksPage api={api} />} />
          </Route>
          <Route element={<ModuleRoute subPage="schedule" />}>
            <Route path="workpacks/schedule" element={<SchedulePage api={api} />} />
          </Route>
          <Route element={<ModuleRoute subPage="create" />}>
            <Route path="workpacks/new" element={<NewWorkPackPage api={api} />} />
          </Route>
          <Route element={<ModuleRoute subPage="print" />}>
            <Route path="workpacks/print" element={<PrintWorkPacksPage api={api} />} />
          </Route>
          <Route path="workpacks/:workpackNumber" element={<WorkPackDetailPage api={api} />} />
          <Route element={<ModuleRoute module="sheets" />}>
            <Route path="timesheets" element={<TimesheetsPage api={api} />} />
            <Route path="timesheets/:id" element={<TimesheetDetailPage api={api} />} />
          </Route>
          <Route element={<ModuleRoute module="mp" />}>
            <Route path="manpower" element={<ManpowerPage />} />
            <Route path="manpower/:badgeNo" element={<WorkerDetailPage />} />
          </Route>
          <Route element={<ModuleRoute module="mh" />}>
            <Route path="man-hours" element={<ManhoursPage />} />
          </Route>
          <Route element={<ModuleRoute subPage="journal" />}>
            <Route path="man-hours/hour-journal" element={<HourJournalPage api={api} />} />
          </Route>
          <Route element={<ModuleRoute subPage="fms" />}>
            <Route path="man-hours/fms-files" element={<FmsFilesPage api={api} />} />
          </Route>
          <Route path="projects" element={<ProjectsPage api={api} />} />
          <Route element={<ModuleRoute subPage="project" />}>
            <Route path="projects/:projectRef" element={<ProjectDetailPage />} />
          </Route>
          <Route element={<ModuleRoute subPage="assignments" />}>
            <Route path="projects/assignments" element={<UsersPage api={api} />} />
          </Route>
          <Route path="*" element={<DashboardPage api={api} />} />
        </Route>
      </Route>
    </Routes>
  );
}
