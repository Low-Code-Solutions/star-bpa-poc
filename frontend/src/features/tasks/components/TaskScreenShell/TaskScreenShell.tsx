import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Icon, type IconName } from '@/components/common/Icon';
import type { Api } from '@/services/apiClient';
import { useTrailTail } from '@/features/navigation/TrailContext';
import { useTaskHeaderSetter } from '../../TaskHeaderContext';
import { useCompleteTask } from '../../hooks/useCompleteTask';
import { useTask } from '../../hooks/useTask';
import type { Task } from '../../tasks.types';

type Props = {
  api: Api;
  taskKey: string;
  /** The form's accessible name and its heading, e.g. "Create Work Pack". */
  title: string;
  onDone: (message?: string) => void;
  /** BPA-148: the prototype's page head: an icon tile and a line under the title ("WP-001248 · Subsea skid 006"). Both optional; without them the heading is the plain one. */
  icon?: IconName;
  subtitle?: string;
  /** BPA-146: the hand-off text given to onDone once the task is completed (the prototype names who acts next). */
  doneMessage?: () => string | undefined;
  /** BPA-146: the screen's own buttons in place of the completion button and Cancel (Sign off Work Pack release has three). Each submit button completes through the same checks. */
  actions?: ReactNode;
  /** Once per task key, when the task arrives: prefill the screen from task.variables (read allow-list, BPA-26). */
  onLoaded?: (task: Task) => void;
  /** The screen's field checks (display rules; S14, ADR 0004). Any message blocks the completion. */
  check: () => string[];
  /** The variables to complete the task with; names must be on the task's write allow-list (bpa.tasks, BPA-26). */
  variables: () => Record<string, unknown>;
  /**
   * False for a screen that saves through its own endpoints and does not complete the task (none today; Book hours, BPA-50, did until BPA-53 made it
   * "Send to Timekeeper"). No completion button then, and submitting the form (Enter in a field) does nothing.
   */
  canComplete?: boolean;
  /** The completion button's text; "Complete task" unless the task means something more specific (Book hours: "Send to Timekeeper", BPA-53). */
  completeLabel?: string;
  /** BPA-146: a secondary "Cancel" beside the completion button (the prototype's forms); it leaves the task open and goes back to the list. None when absent. */
  onCancel?: () => void;
  children: ReactNode;
};

/**
 * The shared frame of every task screen (ADR 0017): loads the task, shows its validationMessages (the save step's BPMN
 * error, G2), blocks on the screen's field checks, completes the task through the task API and shows the contract's error
 * text. Renders: form[aria-label] > h2, the alert list, the screen's fields, and the "Complete task" button last.
 */
export function TaskScreenShell({
  api,
  taskKey,
  title,
  icon,
  subtitle,
  onDone,
  doneMessage,
  actions,
  onLoaded,
  check,
  variables,
  canComplete = true,
  completeLabel = 'Complete task',
  onCancel,
  children,
}: Props) {
  const setHeader = useTaskHeaderSetter();
  const inPage = setHeader !== null && icon !== undefined; // the My tasks page draws the head (icon tile, title, line) above, and the sheet is flat
  useEffect(() => {
    if (inPage) {
      setHeader({ title, subtitle, icon });
      return () => setHeader(null);
    }
  }, [inPage, setHeader, title, subtitle, icon]);
  useTrailTail(title); // BPA-126: the open task's title is the last item of the breadcrumb
  const { data: task } = useTask(api, taskKey);
  const complete = useCompleteTask(api);
  const [messages, setMessages] = useState<string[]>([]);
  const loadedKey = useRef<string | null>(null);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  useEffect(() => {
    if (task && loadedKey.current !== task.key) {
      loadedKey.current = task.key;
      setMessages(task.validationMessages ?? []);
      onLoadedRef.current?.(task);
    }
  }, [task]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canComplete) {
      return;
    }
    const blocked = check();
    setMessages(blocked);
    if (blocked.length > 0) {
      return;
    }
    const result = await complete(taskKey, variables());
    if (result.ok) {
      onDone(doneMessage?.());
    } else {
      setMessages([result.detail ?? `The task could not be completed (${result.status})`]);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label={title} className={inPage ? 'task-sheet task-sheet--page' : 'task-sheet'}>
      {inPage ? null : icon ? (
        <div className="task-head">
          <span className="page-header__tile" aria-hidden="true">
            <Icon name={icon} size={26} strokeWidth={1.8} stroke="var(--primary)" />
          </span>
          <div>
            <h2 className="task-tag">{title}</h2>
            {subtitle ? <div className="page-header__sub">{subtitle}</div> : null}
          </div>
        </div>
      ) : (
        <h2 className="task-tag">{title}</h2>
      )}
      <ErrorMessage messages={messages} />
      {children}
      {canComplete && (
        <div className="task-sheet__actions">
          {actions ?? (
            <>
              <Button type="submit" className="button--primary">
                {completeLabel}
              </Button>
              {onCancel ? <Button onClick={onCancel}>Cancel</Button> : null}
            </>
          )}
        </div>
      )}
    </form>
  );
}
