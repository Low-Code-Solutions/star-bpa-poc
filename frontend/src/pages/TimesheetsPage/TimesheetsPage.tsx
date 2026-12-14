import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { ExportButton, RangePill, dataAsOf } from '@/components/common/ListHeaderTools';
import { PageHeader } from '@/components/common/PageHeader';
import { useDashboardFilters } from '@/features/dashboard/DashboardFilters';
import { useDashboardTimeSheets } from '@/features/dashboard/hooks/useDashboardReads';
import { toCsv } from '@/features/dashboard/reports/csv';
import { isoWeek } from '@/features/dashboard/reports/progress';
import { openWeek, personaGroup } from '@/features/dashboard/sections';
import { useBusinessDate } from '@/features/reference-data';
import { saveBlob } from '@/utils/download';
import { useAuth } from '@/context/AuthContext';
import { LeadershipTimeSheets } from '@/features/dashboard/components/LeadershipTimeSheets';
import { isLeadership } from '@/features/navigation/navigation';
import { TimeSheetsSection } from '@/features/dashboard/components/TimeSheetsSection';
import { useTrail, useTrailBack } from '@/features/navigation/TrailContext';
import { screenFor } from '@/features/tasks/taskScreens';
import { useTasksRead } from '@/features/tasks/hooks/useTasksRead';
import type { TaskSummary } from '@/features/tasks/tasks.types';
import { AccessDenied } from '@/pages/AccessDenied';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';

const SUPERVISOR = 'supervisor';
/** BPA-148: the flow of a time sheet, and the approver step of a persona (its own step is drawn in the theme colour). */
const FLOW = ['Supervisor', 'Timekeeper', 'Production Supervisor', 'PPC Team'];
const STEP_OF: Record<string, string> = {
  timekeeper: 'Timekeeper',
  'production-supervisor': 'Production Supervisor',
  'ppc-team': 'PPC Team',
};

/**
 * Time sheets (BPA-126; the template's "Time sheets" screen): one table, the time sheet lines of the real read (BPA-130, BPA-142) with their filters. BPA-146 (Ahsan, 4 Dec 2026): the second table of
 * "Digital Time sheet ... Ready to book" rows (one per open Book hours task, from before the read existed) is gone; the Supervisor opens Book hours from an icon on the rows of a Work Pack that has an
 * open Book hours task (breadcrumb Dashboard › Time sheets › Book daily hours; the back chevron or the item "Time sheets" closes it). A Work Pack with no line yet is opened from My tasks. A 403 of
 * the task read shows "You don't have access to this page"; the backend's group rules are the real check (ADR 0004).
 */
export function TimesheetsPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const leadership = isLeadership(me?.groups ?? []); // BPA-118: leadership may not read tasks (the backend answers 403), so the page does not ask
  const read = useTasksRead(api, !leadership);
  const [open, setOpen] = useState<TaskSummary | null>(null);
  const Screen = open ? screenFor(open.elementId) : undefined;
  useTrail([{ label: 'Time sheets', to: '/timesheets' }]);
  useTrailBack(open && Screen ? () => setOpen(null) : null);

  const supervisor = me?.groups.includes(SUPERVISOR) ?? false;
  const step = Object.entries(STEP_OF).find(([group]) => me?.groups.includes(group))?.[1];
  const today = useBusinessDate(api);
  const week = today ? openWeek(today) : undefined;
  const { from, to, setRange } = useDashboardFilters();
  const sheets = useDashboardTimeSheets(personaGroup(me?.groups ?? []) ?? '');
  const exportRows = () => {
    const csv = toCsv(
      ['Time sheet', 'Work Pack', 'Yard Supervisor', 'Work date', 'Hours', 'Status'],
      (sheets.data?.rows ?? []).map((r) => [r.id, r.workpackNumber, r.yardSupervisor ?? '', r.workDate, r.hours, r.status]),
    );
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `time-sheets-${today ?? 'export'}.csv`);
  };
  const mine = <span className="step-hl">{step}</span>;
  const flow = FLOW.map((f, i) => (
    <span key={f}>
      {i > 0 ? ' → ' : ''}
      {f === step ? <span className="step-hl">{f}</span> : f}
    </span>
  ));

  if (read.data && !read.data.ok && read.data.status === 403) {
    return <AccessDenied />;
  }
  if (open && Screen) {
    return (
      <>
        <Breadcrumb />
        <Screen
          key={open.key}
          api={api}
          taskKey={open.key}
          onDone={() => {
            setOpen(null);
            void queryClient.invalidateQueries({ queryKey: ['tasks'] });
          }}
          onClose={() => setOpen(null)}
        />
      </>
    );
  }

  const tasks = read.data?.ok ? read.data.tasks.filter((t) => t.elementId === USER_TASKS.bookHours) : [];
  return (
    <>
      <PageHeader
        title="Time sheets"
        subtitle={
          supervisor ? (
            'Your step: Book daily hours · flow Supervisor → Timekeeper → Production Supervisor → PPC Team'
          ) : step ? (
            <>
              Your step: With {mine} · flow {flow}
            </>
          ) : (
            'Read only for your role'
          )
        }
        icon="clock"
        meta={leadership ? undefined : `Data as of ${dataAsOf()}${week ? ` · Week ${isoWeek(week.to)} open` : ''}`}
        actions={
          leadership ? undefined : (
            <>
              <RangePill
                range={from && to ? { from, to } : null}
                fallback={week}
                onChange={(r) => (r ? setRange(r.from, r.to) : week && setRange(week.from, week.to))}
              />
              <ExportButton
                label="Download time sheets (CSV)"
                onClick={exportRows}
                disabled={(sheets.data?.rows.length ?? 0) === 0}
              />
            </>
          )
        }
      />
      {leadership ? (
        <LeadershipTimeSheets />
      ) : (
        <TimeSheetsSection api={api} step={step} week={week} bookHours={supervisor ? { tasks, onOpen: setOpen } : undefined} />
      )}
    </>
  );
}
