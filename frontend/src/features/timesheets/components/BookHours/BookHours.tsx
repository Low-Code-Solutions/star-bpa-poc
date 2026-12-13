import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { saveBlob } from '@/utils/download';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { useReleaseContext } from '@/features/workpacks/hooks/useReleaseContext';
import { ErrorState, LoadingState } from '@/components/common/StateView';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import type { DigitalTimesheetLine, NewDigitalTimesheetLine, TimesheetFileResult, TimesheetLines } from '@/types/api';
import { daysFrom, showDate } from '@/utils/dates';
import { useBookHoursBoard } from '../../hooks/useBookHoursBoard';
import { lineMessages } from '../../lineMessages';
import { downloadTimesheetResultCsv } from '../../services/timesheetFileService';
import { addLine, changeLine, deleteLine, type SaveResult } from '../../services/timesheetService';
import { DayHoursView } from '../DayHoursView';
import { TimesheetFileUpload } from '../TimesheetFileUpload';

type Selection = { timesheetId: string; phase: string; date: string };

const EDITABLE = ['Draft', 'Returned'];

/**
 * BPA-50: the Book daily hours task screen (UserTask_BookHours) on the shared TaskScreenShell. One row per Worker and phase and one
 * column per day of the open week up to today (E2-D15: any date from the start of the open week up to today); a cell opens a line panel
 * with hours, remark (at most 250 characters) and an optional reported completion % (C-E2-10, information only). Lines are saved one at
 * a time through the lines API, and the backend's message is shown as it is. Delete is offered on Draft and Returned lines, after a confirmation
 * (FRD-5-12 §5.12.8.1). BPA-53: completing the task is "Send to Timekeeper" (the shell button; Enter in a line field does not submit). A Returned line can also be
 * deleted, as a Draft one, and the Timekeeper's reason is shown. The task API gives only the Work Pack number; the time sheets, the phases and
 * the open week come from the lines API.
 * BPA-148 (Ahsan, 14 Dec 2026): drawn as docs/ui-prototype/10-Persona-Production-sup.html draws it: the header with the Work Pack, project and work date; the block "Line details" (work date, remark, reported
 * completion %, sent with the lines that are saved), "Hours by Worker and phase" (the day view of BPA-135), "Upload instead" (BPA-52), the Checks on the side, and the buttons "Send to Timekeeper", "Save draft",
 * "Download upload result", "Delete Draft lines" and "Cancel". The week grid and the line panel of BPA-50 stay, folded under "Edit one line of the week". The prototype's CBS and Leave checks are not drawn:
 * no read gives whether a CBS is open or a Worker is on leave (the backend refuses, BPA-75), so the screen does not claim them.
 */
export function BookHours({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const { board, isPending, isError, refetch } = useBookHoursBoard(api, workpackNumber);
  const [blockers, setBlockers] = useState<string[]>([]); // BPA-135: what the day view says blocks "Send to Timekeeper" (display-only; the backend checks again)
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Selection | null>(null);
  const [hours, setHours] = useState('');
  const [remarks, setRemarks] = useState('');
  const [completion, setCompletion] = useState('');
  const [messages, setMessages] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [decisionNotice, setDecisionNotice] = useState('');
  const [date, setDate] = useState('');
  const [dayRemarks, setDayRemarks] = useState('');
  const [dayCompletion, setDayCompletion] = useState('');
  const [dayChecks, setDayChecks] = useState<CheckItem[]>([]);
  const [uploadResult, setUploadResult] = useState<TimesheetFileResult | null>(null);
  const [confirmingDrafts, setConfirmingDrafts] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dayActions = useRef<{ save: () => Promise<void>; deleteDrafts: () => Promise<void> } | null>(null);
  const context = useReleaseContext(api, workpackNumber).data ?? null;

  /**
   * The Work Pack number, and the reason when the hours came back (read allow-list hoursDecision and hoursReason): "Hours returned: …" after a return by
   * the Timekeeper or the Production Supervisor (BPA-53, BPA-56); "Hours rejected: …" after a reject (BPA-56, ASSUMPTION: Jira states it only for a return).
   */
  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWorkpackNumber(task.workpackNumber ?? '');
    const reason = typeof v.hoursReason === 'string' ? v.hoursReason : '';
    const label = v.hoursDecision === 'Returned' ? 'Hours returned' : v.hoursDecision === 'Rejected' ? 'Hours rejected' : '';
    setDecisionNotice(label !== '' && reason !== '' ? `${label}: ${reason}` : '');
  }

  const days = board.length > 0 ? daysFrom(board[0].openWeekStart, board[0].today) : [];
  const workDate = date !== '' && days.includes(date) ? date : (board[0]?.today ?? '');
  const detailMessages = [
    ...(dayRemarks.length > 250 ? ['Remarks can be at most 250 characters'] : []),
    ...lineMessages('1', '', dayCompletion).filter((m) => m.startsWith('Reported')),
  ];
  const checks: CheckItem[] = [
    ...dayChecks,
    {
      label: 'Remark',
      state: dayRemarks.length > 250 ? 'fail' : 'pass',
      detail: dayRemarks.length > 250 ? 'At most 250 characters' : 'OK',
    },
  ];

  async function saveDraft() {
    setProblem(null);
    if (detailMessages.length > 0) {
      setProblem(detailMessages.join(' · '));
      return;
    }
    await dayActions.current?.save();
  }

  async function downloadUploadResult() {
    if (!uploadResult) {
      return;
    }
    const csv = await downloadTimesheetResultCsv(api, uploadResult.id);
    if (csv) {
      saveBlob(csv, `${uploadResult.fileName.replace(/\.(xlsx|csv)$/i, '')}-result.csv`);
    } else {
      setProblem('The result could not be downloaded');
    }
  }
  const lineOf = (sheet: TimesheetLines, phase: string, date: string): DigitalTimesheetLine | undefined =>
    sheet.lines.find((l) => l.phase === phase && l.workDate === date && l.status !== 'Rejected');

  const sheet = selected ? board.find((t) => t.timesheetId === selected.timesheetId) : undefined;
  const line = sheet && selected ? lineOf(sheet, selected.phase, selected.date) : undefined;
  const editable = !line || EDITABLE.includes(line.status);

  function select(target: TimesheetLines, phase: string, date: string) {
    const existing = lineOf(target, phase, date);
    setSelected({ timesheetId: target.timesheetId, phase, date });
    setHours(existing ? String(existing.hours) : '');
    setRemarks(existing?.remarks ?? '');
    setCompletion(existing?.reportedCompletionPct != null ? String(existing.reportedCompletionPct) : '');
    setMessages([]);
    setConfirming(false);
  }

  async function finish(result: SaveResult, timesheetId: string) {
    if (result.ok) {
      await queryClient.invalidateQueries({ queryKey: ['timesheet-lines', timesheetId] });
      setSelected(null);
      setMessages([]);
      setConfirming(false);
    } else {
      setMessages([result.detail ?? `The line could not be saved (${result.status})`]);
    }
  }

  async function save() {
    if (!sheet || !selected) {
      return;
    }
    const found = lineMessages(hours, remarks, completion);
    setMessages(found);
    if (found.length > 0) {
      return;
    }
    const optional = {
      ...(remarks !== '' ? { remarks } : {}),
      ...(completion.trim() !== '' ? { reportedCompletionPct: Number(completion) } : {}),
    };
    const result = line
      ? await changeLine(api, line.id, { hours: Number(hours), ...optional })
      : await addLine(api, sheet.timesheetId, {
          workDate: selected.date,
          phase: selected.phase as NewDigitalTimesheetLine['phase'],
          hours: Number(hours),
          ...optional,
        });
    await finish(result, sheet.timesheetId);
  }

  async function remove() {
    if (sheet && line) {
      await finish(await deleteLine(api, line.id), sheet.timesheetId);
    }
  }

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Book daily hours"
      icon="clock"
      subtitle={
        workpackNumber
          ? [workpackNumber, context?.projectName, workDate ? showDate(workDate) : ''].filter(Boolean).join(' · ')
          : undefined
      }
      onDone={onDone}
      onLoaded={loaded}
      check={() => (detailMessages.length > 0 ? detailMessages : blockers)}
      variables={() => ({})}
      actions={
        <>
          <Button type="submit" className="button--primary">
            Send to Timekeeper
          </Button>
          <Button onClick={() => void saveDraft()}>Save draft</Button>
          <Button disabled={!uploadResult} onClick={() => void downloadUploadResult()}>
            Download upload result
          </Button>
          <Button className="button--danger" onClick={() => setConfirmingDrafts(true)}>
            Delete Draft lines
          </Button>
          {onClose ? <Button onClick={onClose}>Cancel</Button> : null}
        </>
      }
    >
      {decisionNotice !== '' && <p className="notice">{decisionNotice}</p>}
      {problem ? (
        <p role="alert" className="notice notice--error">
          {problem}
        </p>
      ) : null}
      {confirmingDrafts ? (
        <p role="group" aria-label="Confirm delete Draft lines" className="notice">
          {`Delete the Draft lines of ${showDate(workDate)}?`}{' '}
          <Button
            onClick={async () => {
              setConfirmingDrafts(false);
              await dayActions.current?.deleteDrafts();
            }}
          >
            Yes, delete
          </Button>{' '}
          <Button onClick={() => setConfirmingDrafts(false)}>No, keep them</Button>
        </p>
      ) : null}
      {isError ? <ErrorState onRetry={refetch} /> : null}
      {isPending ? <LoadingState /> : null}
      <div className="create-grid">
        <div className="create-grid__blocks">
          {board.length > 0 ? (
            <section className="block" aria-label="Line details">
              <h3 className="block__title">
                <Icon name="calendar" size={18} /> Line details
              </h3>
              <div className="kv-grid kv-grid--fields">
                <Field label="Work date (open week)">
                  <select value={workDate} onChange={(e) => setDate(e.target.value)}>
                    {days.map((d) => (
                      <option key={d} value={d}>
                        {showDate(d)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Remark (optional, max 250)">
                  <input value={dayRemarks} onChange={(e) => setDayRemarks(e.target.value)} />
                  <small className="block__hint">{`${dayRemarks.length} / 250`}</small>
                </Field>
                <Field label="Reported completion % (optional)">
                  <input inputMode="decimal" value={dayCompletion} onChange={(e) => setDayCompletion(e.target.value)} />
                  <small className="block__hint">For information. PPC approves the %</small>
                </Field>
              </div>
            </section>
          ) : null}
          {board.length > 0 ? (
            <DayHoursView
              api={api}
              workpackNumber={workpackNumber}
              board={board}
              onBlockers={setBlockers}
              date={workDate}
              lineDetails={{ remarks: dayRemarks, completion: dayCompletion }}
              actions={dayActions}
              onChecks={setDayChecks}
            />
          ) : null}
          <TimesheetFileUpload
            api={api}
            onSaved={() => void queryClient.invalidateQueries({ queryKey: ['timesheet-lines'] })}
            onResult={setUploadResult}
          />
          <details className="week-edit">
            <summary>Edit one line of the week</summary>
            {isError || isPending ? null : board.length === 0 ? (
              <p>No time sheets for this Work Pack</p>
            ) : (
              <table className="sign-table" aria-label="Hours by Worker, phase and day">
                <thead>
                  <tr>
                    <th scope="col">Worker and phase</th>
                    {days.map((d) => (
                      <th scope="col" key={d}>
                        {showDate(d)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {board.flatMap((t) =>
                    t.submissionStatus === 'Cancelled'
                      ? [
                          <tr key={t.timesheetId}>
                            <td colSpan={days.length + 1}>{`${t.employeeRef}: time sheet Cancelled, no hours can be booked`}</td>
                          </tr>,
                        ]
                      : t.phases.map((phase) => (
                          <tr key={`${t.timesheetId}-${phase}`}>
                            <th scope="row">{`${t.employeeRef} ${phase}`}</th>
                            {days.map((d) => {
                              const existing = lineOf(t, phase, d);
                              return (
                                <td key={d}>
                                  <Button
                                    aria-label={`${t.employeeRef} ${phase} ${showDate(d)}`}
                                    onClick={() => select(t, phase, d)}
                                  >
                                    {existing ? existing.hours : '+'}
                                  </Button>
                                </td>
                              );
                            })}
                          </tr>
                        )),
                  )}
                </tbody>
              </table>
            )}
            {sheet && selected && (
              <section
                aria-label="Hour line"
                className="context-panel"
                // Enter in a field must not submit the form, which now means "Send to Timekeeper" (BPA-53)
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                    e.preventDefault();
                  }
                }}
              >
                <h3>{`${sheet.employeeRef} ${selected.phase} ${showDate(selected.date)}`}</h3>
                <ErrorMessage messages={messages} />
                {!editable && line && <p className="notice">{`Line is not editable (status ${line.status})`}</p>}
                <Field label="Hours" className="field--number">
                  <input inputMode="decimal" value={hours} readOnly={!editable} onChange={(e) => setHours(e.target.value)} />
                </Field>
                <Field label="Remarks">
                  <input value={remarks} readOnly={!editable} onChange={(e) => setRemarks(e.target.value)} />
                </Field>
                <Field label="Reported completion %" className="field--number">
                  <input
                    inputMode="decimal"
                    value={completion}
                    readOnly={!editable}
                    onChange={(e) => setCompletion(e.target.value)}
                  />
                </Field>
                {editable && (
                  <Button className="button--primary" onClick={save}>
                    Save line
                  </Button>
                )}
                {line && EDITABLE.includes(line.status) && !confirming && (
                  <Button onClick={() => setConfirming(true)}>Delete line</Button>
                )}
                {line && EDITABLE.includes(line.status) && confirming && (
                  <p role="group" aria-label="Confirm delete">
                    Delete this line?
                    <Button onClick={remove}>Yes, delete</Button>
                    <Button onClick={() => setConfirming(false)}>No, keep it</Button>
                  </p>
                )}
              </section>
            )}
          </details>
        </div>
        {board.length > 0 ? <ChecksAside checks={checks} /> : null}
      </div>
    </TaskScreenShell>
  );
}
