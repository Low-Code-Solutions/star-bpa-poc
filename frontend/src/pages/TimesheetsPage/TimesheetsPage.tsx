import { useState } from 'react';
import { can } from '@/features/navigation/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { Button } from '@/components/common/Button';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingState } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { TimeSheetsSection } from '@/features/dashboard/components/TimeSheetsSection';
import { useTrail, useTrailBack } from '@/features/navigation/TrailContext';
import { screenFor } from '@/features/tasks/taskScreens';
import { useTasksRead } from '@/features/tasks/hooks/useTasksRead';
import type { TaskSummary } from '@/features/tasks/tasks.types';
import { AccessDenied } from '@/pages/AccessDenied';
import type { Api } from '@/services/apiClient';
import { USER_TASKS } from '@/utils/constants';

const EMPTY = '–';
/** The template's empty text of a list (03-Personas-all.html :341). */
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

/**
 * Time sheets (BPA-126; the template's "Time sheets" screen). Today's data only (decision 27 Nov 2026): no endpoint lists time sheets across Work Packs, so the Supervisor sees one row
 * "Digital Time sheet" per open Book hours task, "Ready to book", and the action "Book hours" opens that task in place (breadcrumb Dashboard › Time sheets › Book daily hours; the
 * item "Time sheets" closes it). Another persona with the item sees the empty list. ASSUMPTION: the columns no endpoint can fill show "–"; "Ready to book" is the template's word.
 * A 403 of the read shows "You don't have access to this page"; the backend's group rules are the real check (ADR 0004).
 */
export function TimesheetsPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const read = useTasksRead(api);
  const [open, setOpen] = useState<TaskSummary | null>(null);
  const Screen = open ? screenFor(open.elementId) : undefined;
  useTrail([{ label: 'Time sheets', to: '/timesheets' }]);
  useTrailBack(open && Screen ? () => setOpen(null) : null);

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

  const supervisor = can(me?.groups ?? [], 'bookHours');
  const tasks = read.data?.ok ? read.data.tasks.filter((t) => t.elementId === USER_TASKS.bookHours) : [];
  const rows: ListRow[] = supervisor
    ? tasks.map((t) => ({
        key: t.key,
        cells: [
          'Digital Time sheet',
          t.workpackNumber ?? EMPTY,
          EMPTY,
          EMPTY,
          EMPTY,
          'Ready to book',
          <Button key="open" onClick={() => setOpen(t)}>
            Book hours
          </Button>,
        ],
      }))
    : [];
  return (
    <>
      <PageHeader
        title="Time sheets"
        subtitle={
          supervisor
            ? 'Your step: Book daily hours · flow Supervisor → Timekeeper → Production Supervisor → PPC Team'
            : 'Read only for your role'
        }
        icon="clock"
      />
      {read.data === undefined || (!read.data.ok && read.isFetching) ? (
        <LoadingState />
      ) : read.data.ok ? (
        <ListTable
          label="Time sheets"
          columns={['Time sheet', 'Work Pack', 'Yard Supervisor', 'Work date', 'Hours', 'Status']}
          rows={rows}
          empty={NOTHING}
        />
      ) : (
        <ErrorState onRetry={() => void read.refetch()} />
      )}
      <TimeSheetsSection />
    </>
  );
}
