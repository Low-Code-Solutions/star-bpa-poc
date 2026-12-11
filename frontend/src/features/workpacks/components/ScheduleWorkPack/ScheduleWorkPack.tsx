import { useState } from 'react';
import { Field } from '@/components/common/Field';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { handOffMessage } from '@/utils/handOff';
import { ChecksAside, type CheckItem } from '../ChecksAside';
import { useLookAhead } from '../../hooks/useLookAhead';
import { scheduleMessages } from '../../scheduleMessages';

type Details = { activityRef: string; drawingRef: string; departmentRef: string; completionDate: string };

const NO_DETAILS: Details = { activityRef: '', drawingRef: '', departmentRef: '', completionDate: '' };

/**
 * BPA-11: the Schedule Work Pack task screen (UserTask_ScheduleWorkPack) on the shared TaskScreenShell. The Production Planner sees
 * the Work Pack, its date to complete and the three Look-Ahead PPC Plan-Dates for its drawing, all read-only (no source says which
 * Plan-Date drives the start, so the Planner decides), and enters the planned start and end. The lead-time and order rules are the
 * save step's: the task comes back showing them. An end after the date to complete only shows a notice (D26). A scheduled Work Pack
 * is not scheduled again (D27). Field spec: docs/form-specs/Form_ScheduleWorkPack.form, with the data model's variable names
 * plannedStartDate and plannedEndDate (BPA-46 Q2; the bpa.tasks write allow-list). BPA-146: laid out as the prototype draws it (blocks and a live "Checks" aside), "Schedule" and "Cancel", and the hand-off
 * "<WP> scheduled from <date>. Next step: Production Team.". The prototype's "Lead time" check is not drawn: the lead time is backend configuration (D9) and no read gives it.
 */
export function ScheduleWorkPack({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [details, setDetails] = useState<Details>(NO_DETAILS);
  const [plannedStart, setPlannedStart] = useState('');
  const [plannedEnd, setPlannedEnd] = useState('');
  const lookAhead = useLookAhead(api, workpackNumber);
  // The save step's messages for the dates the task came back with. The lead time (7 days, backend configuration D9) has no read, so the screen cannot check it live; the step's own text is shown in
  // the "Dates valid" check until a date changes (Ahsan, 3 Dec 2026). A proposed read of the lead time would let the check run as the user types.
  const [returned, setReturned] = useState<{ messages: string[]; start: string; end: string } | null>(null);

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    setWorkpackNumber(task.workpackNumber ?? '');
    setDetails({
      activityRef: text(v.activityRef),
      drawingRef: text(v.drawingRef),
      departmentRef: text(v.departmentRef),
      completionDate: text(v.completionDate),
    });
    // A task sent back by the save step keeps what was entered.
    setPlannedStart(text(v.plannedStartDate));
    setPlannedEnd(text(v.plannedEndDate));
    setReturned(
      task.validationMessages?.length
        ? { messages: task.validationMessages, start: text(v.plannedStartDate), end: text(v.plannedEndDate) }
        : null,
    );
  }

  const dates: Array<[string, string | undefined]> = lookAhead
    ? [
        ['Shop Drg Mark', lookAhead.shopDrgMarkPlanDate],
        ['Assembly / Integration', lookAhead.assemblyPlanDate],
        ['Weld Map Drawing', lookAhead.weldMapPlanDate],
      ]
    : [];
  const hasDates = dates.some(([, date]) => date);
  // ISO dates compare as text. Equal dates give no notice (D26).
  const lateEnd = plannedEnd !== '' && details.completionDate !== '' && plannedEnd > details.completionDate;

  const endState: CheckItem['state'] = plannedEnd === '' ? 'fail' : lateEnd ? 'warn' : 'pass';
  const refused = returned !== null && returned.start === plannedStart && returned.end === plannedEnd;
  const datesValid = !refused && plannedStart !== '' && plannedEnd !== '' && plannedEnd >= plannedStart;
  const checks: CheckItem[] = [
    { label: 'Work Pack released', state: 'pass', detail: workpackNumber },
    {
      label: 'Dates valid',
      state: datesValid ? 'pass' : 'fail',
      detail: datesValid
        ? `${showDate(plannedStart)} to ${showDate(plannedEnd)}`
        : refused
          ? returned.messages.join(' · ')
          : 'Enter a start and an end, the end not before the start',
    },
    {
      label: 'Date to complete',
      state: endState,
      detail:
        plannedEnd === ''
          ? 'Enter a planned end'
          : lateEnd
            ? `Ends after ${showDate(details.completionDate)}`
            : `Ends on or before ${showDate(details.completionDate)}`,
    },
  ];

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Schedule Work Pack"
      completeLabel="Schedule"
      onCancel={onClose}
      onDone={onDone}
      doneMessage={() => handOffMessage(`${workpackNumber} scheduled from ${showDate(plannedStart)}.`, 'production-team')}
      onLoaded={loaded}
      check={() => scheduleMessages(plannedStart, plannedEnd)}
      variables={() => ({ plannedStartDate: plannedStart, plannedEndDate: plannedEnd })}
    >
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Work Pack details" className="context-panel block">
            <h3 className="block__title">Work Pack</h3>
            <label className="field field--number">
              Workpack number
              <input value={workpackNumber} readOnly tabIndex={-1} aria-readonly="true" />
            </label>
            <dl>
              <dt>Activity</dt>
              <dd>{details.activityRef}</dd>
              <dt>Drawing</dt>
              <dd>{details.drawingRef}</dd>
              <dt>Department</dt>
              <dd>{details.departmentRef}</dd>
              <dt>Date to complete</dt>
              <dd>{showDate(details.completionDate)}</dd>
            </dl>
          </section>
          <section className="block">
            <h3 className="block__title">Look-Ahead plan · read only</h3>
            {lookAhead && hasDates && (
              <div aria-label="Look-Ahead PPC plan dates" role="region" className="context-panel">
                <dl>
                  {dates.map(([label, date]) => (
                    <div key={label} className="context-panel__pair">
                      <dt>{label}</dt>
                      <dd>{date ? showDate(date) : 'Not set'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {lookAhead && !hasDates && <p className="notice">{`No Look-Ahead plan dates for ${lookAhead.drawingRef}`}</p>}
          </section>
          <section className="block">
            <h3 className="block__title">Schedule</h3>
            <Field label="Planned start">
              <input type="date" value={plannedStart} onChange={(e) => setPlannedStart(e.target.value)} />
            </Field>
            <Field label="Planned end">
              <input type="date" value={plannedEnd} onChange={(e) => setPlannedEnd(e.target.value)} />
            </Field>
            {lateEnd && (
              <p
                role="status"
                className="notice"
              >{`Planned end is after the date to complete (${showDate(details.completionDate)})`}</p>
            )}
          </section>
        </div>
        <ChecksAside checks={checks} />
      </div>
    </TaskScreenShell>
  );
}
