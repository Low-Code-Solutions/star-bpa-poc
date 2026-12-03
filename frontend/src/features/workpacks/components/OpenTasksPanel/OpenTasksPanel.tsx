import { useNavigate } from 'react-router';
import { QueryStatus } from '@/components/common/StateView';
import type { Api } from '@/services/apiClient';
import { useWorkPackOpenTasks } from '../../hooks/useWorkPackOpenTasks';

const age = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? 'open today' : `open ${days} day${days === 1 ? '' : 's'}`;
};

/**
 * BPA-73: the open user tasks on this Work Pack, from every group, as a side panel. A task of one of the user's own groups is a button that opens it on My tasks
 * (BPA-146; it was the Home page); the others are listed, for their group, with nothing to open them with (the backend answers 403 to anyone else anyway). If the process engine
 * cannot be read, only this panel says so: the rest of the page does not depend on it.
 */
export function OpenTasksPanel({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const navigate = useNavigate();
  const query = useWorkPackOpenTasks(api, workpackNumber);
  const tasks = query.isError ? undefined : query.data; // BPA-137: no old tasks under an error
  return (
    <aside aria-label="Open tasks" className="open-tasks">
      <h3>Open tasks</h3>
      <QueryStatus query={query} isFailed={(d) => d === null} cards={1} />
      {tasks && tasks.length === 0 ? <p>No open tasks</p> : null}
      {tasks && tasks.length > 0 ? (
        <ul className="register">
          {tasks.map((t) => (
            <li key={t.key}>
              {t.canOpen ? (
                <button type="button" onClick={() => navigate('/tasks', { state: { taskKey: t.key } })}>
                  Open {t.name}
                </button>
              ) : (
                <span>{t.name}</span>
              )}{' '}
              <small>
                {t.canOpen ? '' : `for ${t.candidateGroups.join(', ')}, `}
                {age(t.creationDate)}
              </small>
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  );
}
