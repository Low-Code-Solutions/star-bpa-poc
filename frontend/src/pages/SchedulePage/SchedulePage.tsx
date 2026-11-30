import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { Button } from '@/components/common/Button';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { QueryStatus } from '@/components/common/StateView';
import { useTrail, useTrailBack } from '@/features/navigation/TrailContext';
import { screenFor } from '@/features/tasks/taskScreens';
import { useTasksRead } from '@/features/tasks/hooks/useTasksRead';
import type { TaskSummary } from '@/features/tasks/tasks.types';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import { showDate } from '@/utils/dates';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';

const EMPTY = '–';
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

/**
 * Work Packs › Schedule (BPA-126; the template's "Schedule" screen, a tool of the Work Packs page for the Production Planner: ASSUMPTION, Q-S). The Released Work Packs, and for each
 * one whose Schedule Work Pack task is open the action "Schedule", which opens that task in place (breadcrumb Dashboard › Work Packs › Schedule › Schedule Work Pack); without an open
 * task the row offers "View". The menu keeps "Work Packs" highlighted. The backend's group rules are the real check (ADR 0004).
 */
export function SchedulePage({ api }: { api: Api }) {
  const queryClient = useQueryClient();
  const list = useWorkPackList(api, { status: 'Released' });
  const read = useTasksRead(api);
  const [open, setOpen] = useState<TaskSummary | null>(null);
  const Screen = open ? screenFor(open.elementId) : undefined;
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    { label: 'Schedule', to: '/workpacks/schedule' },
  ]);
  useTrailBack(open && Screen ? () => setOpen(null) : null);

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
            void queryClient.invalidateQueries({ queryKey: ['workpacks'] });
          }}
          onClose={() => setOpen(null)}
        />
      </>
    );
  }

  const tasks = read.data?.ok ? read.data.tasks : [];
  const rows: ListRow[] = (list.data ?? []).map((w) => {
    const task = tasks.find((t) => t.elementId === USER_TASKS.scheduleWorkPack && t.workpackNumber === w.workpackNumber);
    return {
      key: w.workpackNumber,
      cells: [
        w.workpackNumber,
        w.projectRef,
        w.status,
        w.plannedStartDate ? showDate(w.plannedStartDate) : EMPTY,
        w.plannedEndDate ? showDate(w.plannedEndDate) : EMPTY,
        task ? (
          <Button key="s" onClick={() => setOpen(task)}>
            Schedule
          </Button>
        ) : (
          <Link key="v" to={`/workpacks/${w.workpackNumber}`} state={{ from: 'schedule' }}>
            View
          </Link>
        ),
      ],
    };
  });
  return (
    <>
      <PageHeader title="Schedule" icon="wp" />
      <QueryStatus query={list} isFailed={(d) => d === null} />
      {list.data && !list.isError ? (
        <ListTable label="Schedule" columns={['Work Pack', 'Project', 'Status', 'Start', 'Finish']} rows={rows} empty={NOTHING} />
      ) : null}
    </>
  );
}
