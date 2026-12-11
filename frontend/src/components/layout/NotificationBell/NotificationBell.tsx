import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { useAssignmentFileEntries } from '@/features/assignment-files';
import { markAllRead, useBell, useStream } from '@/features/live';
import { LeadershipNotifications } from '@/features/dashboard/components/LeadershipControls';
import { isLeadership } from '@/features/navigation/navigation';
import type { Api } from '@/services/apiClient';
import type { BellItem } from '@/types/api';
import { showDate, showInstantDate } from '@/utils/dates';
import { PERSONAS } from '@/utils/personas';

/**
 * The notification bell of the top bar (BPA-147 checkpoint 3; docs/ui-screen-map.md 11.2: a 40 px icon button "Notifications", before "Dark mode"). A small pill in the prototype's dot colour (#B88A00)
 * holds the count of new tasks and unread messages ("9+" above nine; the prototype draws a dot only, so the number is an ASSUMPTION asked in plan question Q11). The button opens a popover: the newest ten
 * items ("New task: <name> · <Work Pack>", "<Persona>: <text>"), "Mark all as read", and the loading, empty, error and "Reconnecting…" states. A user whose only group is `leadership` has no bell (ADR
 * 0005: the stream and the reads are 403). The drawing-revised notices are not here (decision of the Build Lead, 4 Dec 2026). Esc and a click outside close it; focus returns to the button.
 */
export function NotificationBell({ api }: { api: Api }) {
  const { me } = useAuth();
  if (!me) {
    return null;
  }
  if (isLeadership(me.groups)) {
    return <LeadershipNotifications />; // the derived lines of the dashboard, no stored notifications, stream or chat (ADR 0005)
  }
  return <Bell api={api} />;
}

const nameOf = (username: string) => PERSONAS[username]?.name ?? username;

const PENDING_LINES = 5;

function Bell({ api }: { api: Api }) {
  const query = useBell(api);
  const { state } = useStream();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { me } = useAuth();
  const bell = query.isError ? undefined : query.data;
  // BPA-148 (Ahsan, 12 Dec 2026): the Production Team is also told what is pending for them: each Work Pack that waits for an assignment file (no Camunda task exists for it, BPA-12). They stay while the file is
  // missing (a to-do, not something "read"), count in the badge and open the Work Pack's Assignment file tab.
  const waiting = useAssignmentFileEntries(api, me?.groups ?? []).entries;
  const pending = waiting.slice(0, PENDING_LINES);
  const pendingAll = waiting.length;
  const total = (bell?.total ?? 0) + pendingAll;

  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  async function markAll() {
    setMarking(true);
    await markAllRead(api);
    await queryClient.invalidateQueries({ queryKey: ['bell'] });
    await queryClient.invalidateQueries({ queryKey: ['chat'] });
    setMarking(false);
  }

  const go = (to: string, state?: unknown) => {
    setOpen(false);
    navigate(to, { state });
  };

  return (
    <div
      ref={root}
      className="bell"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="topbar__icon bell__button"
        aria-label="Notifications"
        title="Notifications"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="bell" />
        {total > 0 ? (
          <span className="bell__count" aria-hidden="true">
            {total > 9 ? '9+' : total}
          </span>
        ) : null}
      </button>
      <span className="visually-hidden" aria-live="polite">
        {total > 0 ? `${total} new` : ''}
      </span>
      {open ? (
        <div role="dialog" aria-label="Notifications" className="bell__panel">
          <div className="bell__head">
            <h2 className="bell__title">Notifications</h2>
            <button
              type="button"
              className="bell__mark"
              disabled={marking || (bell?.total ?? 0) === 0}
              onClick={() => void markAll()}
            >
              Mark all as read
            </button>
          </div>
          {state === 'reconnecting' ? <p className="bell__status">Reconnecting…</p> : null}
          <QueryStatus query={query} isFailed={(d) => d === null} cards={1} />
          {bell || pendingAll > 0 ? (
            (bell?.items.length ?? 0) === 0 && pendingAll === 0 ? (
              <p className="bell__empty">You are all caught up</p>
            ) : (
              <ul className="bell__list">
                {pending.map((f) => (
                  <li key={`file-${f.workpackNumber}`}>
                    <button
                      type="button"
                      className="bell__item"
                      onClick={() => go(`/workpacks/${f.workpackNumber}`, { tab: 'Assignment file' })}
                    >
                      <span className="bell__text">{`To do: Submit Worker assignment · ${f.workpackNumber}. Upload the Worker assignment file; ${f.overdue ? 'overdue since' : 'planned start'} ${showDate(f.plannedStartDate)}`}</span>
                    </button>
                  </li>
                ))}
                {pendingAll > pending.length ? (
                  <li>
                    <button type="button" className="bell__item" onClick={() => go('/tasks')}>
                      <span className="bell__text">{`and ${pendingAll - pending.length} more Work Packs waiting for an assignment file`}</span>
                    </button>
                  </li>
                ) : null}
                {(bell?.items ?? []).map((item, i) => (
                  <li key={`${item.kind}-${item.key ?? item.threadId ?? i}-${item.at}`}>{row(item, go)}</li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** One line of the list: a task opens My tasks, a Work Pack message opens its Work Pack on the Chat tab; a direct message opens its conversation on the Messages page (checkpoint 5). */
function row(item: BellItem, go: (to: string, state?: unknown) => void) {
  const text =
    item.kind === 'Task'
      ? `New task: ${item.title}${item.workpackNumber ? ` · ${item.workpackNumber}` : ''}`
      : `${nameOf(item.title)}: ${item.text ?? ''}`;
  const body = (
    <>
      <span className="bell__text">{text}</span>
      <span className="bell__when">{showInstantDate(item.at)}</span>
    </>
  );
  if (item.kind === 'Task') {
    return (
      <button type="button" className="bell__item" onClick={() => go('/tasks')}>
        {body}
      </button>
    );
  }
  if (item.workpackNumber) {
    return (
      <button type="button" className="bell__item" onClick={() => go(`/workpacks/${item.workpackNumber}`, { tab: 'Chat' })}>
        {body}
      </button>
    );
  }
  if (item.peer) {
    return (
      <button type="button" className="bell__item" onClick={() => go(`/messages/direct/${item.peer}`)}>
        {body}
      </button>
    );
  }
  return <div className="bell__item bell__item--plain">{body}</div>;
}
