import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { PageHeader } from '@/components/common/PageHeader';
import { QueryStatus } from '@/components/common/StateView';
import { StatusPill } from '@/components/common/StatusPill';
import { Toast } from '@/components/common/Toast';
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
 * Work Packs › Schedule (BPA-126; the template's "Schedule" screen, a tool of the Work Packs page for the Production Planner: ASSUMPTION, Q-S). BPA-146: as the prototype draws it: the sub-title
 * "Schedule Released Work Packs · planned dates are fixed once saved", the Released and In Progress Work Packs (ASSUMPTION, the prototype's rows), an icon action per row (a calendar "Schedule"
 * for a Work Pack whose Schedule Work Pack task is open, which opens that task in place; an eye "View" otherwise) and a pager of ten. The hand-off text of a saved schedule shows as a banner.
 * The menu keeps "Work Packs" highlighted. The backend's group rules are the real check (ADR 0004).
 */
export function SchedulePage({ api }: { api: Api }) {
  const queryClient = useQueryClient();
  const list = useWorkPackList(api, {});
  const read = useTasksRead(api);
  const [open, setOpen] = useState<TaskSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(0);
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
          onDone={(message) => {
            setOpen(null);
            setNotice(message ?? null);
            void queryClient.invalidateQueries({ queryKey: ['tasks'] });
            void queryClient.invalidateQueries({ queryKey: ['workpacks'] });
          }}
          onClose={() => setOpen(null)}
        />
      </>
    );
  }

  const tasks = read.data?.ok ? read.data.tasks : [];
  const scheduled = (list.data ?? []).filter((w) => w.status === 'Released' || w.status === 'In Progress');
  const at = Math.min(page, Math.max(0, Math.ceil(scheduled.length / PAGE_SIZE) - 1));
  const rows: ListRow[] = scheduled.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((w) => {
    const task = tasks.find((t) => t.elementId === USER_TASKS.scheduleWorkPack && t.workpackNumber === w.workpackNumber);
    return {
      key: w.workpackNumber,
      cells: [
        w.workpackNumber,
        w.projectRef,
        <StatusPill key="s" status={w.status} />,
        w.plannedStartDate ? showDate(w.plannedStartDate) : EMPTY,
        w.plannedEndDate ? showDate(w.plannedEndDate) : EMPTY,
      ],
      action: task ? (
        <button
          type="button"
          className="row-action row-action--icon"
          aria-label={`Schedule ${w.workpackNumber}`}
          title="Schedule"
          onClick={() => setOpen(task)}
        >
          <Icon name="calendar" size={18} strokeWidth={1.8} />
        </button>
      ) : (
        <Link
          className="row-action row-action--icon"
          to={`/workpacks/${w.workpackNumber}`}
          state={{ from: 'schedule' }}
          aria-label={`View ${w.workpackNumber}`}
          title="View"
        >
          <Icon name="eye" size={18} strokeWidth={1.8} />
        </Link>
      ),
    };
  });
  return (
    <>
      <PageHeader title="Schedule" subtitle="Schedule Released Work Packs · planned dates are fixed once saved" icon="wp" />
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <QueryStatus query={list} isFailed={(d) => d === null} />
      {list.data && !list.isError ? (
        <>
          <ListTable
            label="Schedule"
            columns={['Work Pack', 'Project', 'Status', 'Start', 'Finish']}
            rows={rows}
            empty={NOTHING}
          />
          <Pager page={at} total={scheduled.length} onChange={setPage} />
        </>
      ) : null}
    </>
  );
}
