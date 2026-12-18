import { useState } from 'react';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { useActivities, useBusinessDate } from '@/features/reference-data';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { handOffMessage } from '@/utils/handOff';
import { ChecksAside, type CheckItem } from '../ChecksAside';
import { useReleaseContext } from '../../hooks/useReleaseContext';
import { useWorkPack } from '../../hooks/useWorkPack';
import { useLookAhead } from '../../hooks/useLookAhead';
import { baselineMessages, scheduleMessages } from '../../scheduleMessages';

type Details = { activityRef: string; drawingRef: string; departmentRef: string; completionDate: string };

/** Mirrors app.lead-time-days (D9, backend configuration): shown only; the save step decides (BPA-11). ASSUMPTION: no read gives the value. */
const LEAD_TIME_DAYS = 7;
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** The prototype calls the Engineering phase "E&I". */
const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);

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
  const context = useReleaseContext(api, workpackNumber).data ?? null;
  const detail = useWorkPack(api, workpackNumber).data;
  const activities = useActivities(api);
  const businessDate = useBusinessDate(api);
  const overview = detail && 'detail' in detail ? detail.detail.overview : undefined;
  const summary = detail && 'detail' in detail ? detail.detail.summary : undefined;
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
  // the project baseline: the baseline of the Work Pack's activity (17 Dec 2026, ASSUMPTION); the save step checks it again
  const baseline = activities.find((a) => a.activityRef === details.activityRef);
  const baselineProblems = baselineMessages(plannedStart, plannedEnd, baseline?.baselineStart, baseline?.baselineEnd);
  const earliest = businessDate ? plusDays(businessDate, LEAD_TIME_DAYS) : '';
  const checks: CheckItem[] = [
    { label: 'Work Pack released', state: 'pass', detail: summary?.status ?? 'Released' },
    {
      label: 'Lead time',
      state: !earliest || plannedStart === '' || plannedStart >= earliest ? 'pass' : 'fail',
      detail: earliest ? `Not earlier than ${showDate(earliest)}` : `${LEAD_TIME_DAYS} days`,
    },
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
      label: 'Project baseline',
      state: !baseline?.baselineStart && !baseline?.baselineEnd ? 'pass' : baselineProblems.length ? 'fail' : 'pass',
      detail:
        baseline?.baselineStart && baseline.baselineEnd
          ? baselineProblems.length
            ? baselineProblems.join(' · ')
            : `Inside ${showDate(baseline.baselineStart)} to ${showDate(baseline.baselineEnd)}`
          : 'The activity has no baseline',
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

  const activity = activities.find((a) => a.activityRef === details.activityRef);
  const fact = (label: string, value: string) => (
    <div key={label}>
      <span>{label}</span>
      <strong>{value || '–'}</strong>
    </div>
  );

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Schedule Work Pack"
      icon="tasks"
      subtitle={workpackNumber ? `${workpackNumber}${context?.projectName ? ` · ${context.projectName}` : ''}` : undefined}
      completeLabel="Schedule"
      onCancel={onClose}
      onDone={onDone}
      doneMessage={() => handOffMessage(`${workpackNumber} scheduled from ${showDate(plannedStart)}.`, 'production-team')}
      onLoaded={loaded}
      check={() => scheduleMessages(plannedStart, plannedEnd, baseline?.baselineStart, baseline?.baselineEnd)}
      variables={() => ({ plannedStartDate: plannedStart, plannedEndDate: plannedEnd })}
    >
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Look-Ahead plan
            </h3>
            <div className="kv-grid" {...(hasDates ? { role: 'region', 'aria-label': 'Look-Ahead PPC plan dates' } : {})}>
              {lookAhead && hasDates ? (
                dates.map(([label, date]) => fact(label, date ? showDate(date) : 'Not set'))
              ) : lookAhead ? (
                <div className="kv-grid__wide">
                  <span>Look-Ahead</span>
                  <strong>{`No Look-Ahead plan dates for ${lookAhead.drawingRef}`}</strong>
                </div>
              ) : null}
              {fact(
                'Lead time',
                earliest ? `${LEAD_TIME_DAYS} days · earliest date ${showDate(earliest)}` : `${LEAD_TIME_DAYS} days`,
              )}
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="calendar" size={18} /> Schedule
            </h3>
            <div className="kv-grid">
              <Field label="Planned start">
                <input
                  type="date"
                  value={plannedStart}
                  min={baseline?.baselineStart ?? undefined}
                  max={baseline?.baselineEnd ?? undefined}
                  onChange={(e) => setPlannedStart(e.target.value)}
                />
              </Field>
              <Field label="Planned end">
                <input
                  type="date"
                  value={plannedEnd}
                  min={baseline?.baselineStart ?? undefined}
                  max={baseline?.baselineEnd ?? undefined}
                  onChange={(e) => setPlannedEnd(e.target.value)}
                />
              </Field>
            </div>
            {lateEnd && (
              <p
                role="status"
                className="notice"
              >{`Planned end is after the date to complete (${showDate(details.completionDate)})`}</p>
            )}
          </section>
          <section aria-label="Work Pack details" className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Work Pack
            </h3>
            <div className="kv-grid">
              {fact('Work Pack', workpackNumber)}
              {fact('Status', summary?.status ?? 'Released')}
              {fact('Stage', 'Released · to schedule')}
              {fact('Estimate', overview ? `${overview.phases.reduce((t, p) => t + p.manhours, 0)} h` : '')}
              {fact('Department', details.departmentRef)}
              {fact('Date to complete', details.completionDate ? showDate(details.completionDate) : '')}
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="folder" size={18} /> Project and activity
            </h3>
            <div className="kv-grid">
              {fact('Project', `${activity?.projectRef ?? ''}${context?.projectName ? ` ${context.projectName}` : ''}`.trim())}
              {fact('Job Code', activity?.jobCodeRef ?? '')}
              {fact('WBS', activity?.wbsRef ?? '')}
              {fact('Activity', activity ? `${activity.activityRef} ${activity.activityName}` : details.activityRef)}
              {fact('FAC CRPO', activity?.facCrpo ?? '')}
              {fact('FAC Type · Name', [activity?.facType, activity?.facName].filter(Boolean).join(' · '))}
              {fact('Discipline', activity?.discipline ?? '')}
              {fact('CBS', context?.cbsCode ?? '')}
              {fact(
                'Baseline',
                activity?.baselineStart ? `${showDate(activity.baselineStart)} – ${showDate(activity.baselineEnd)}` : '',
              )}
              {fact('Budgeted units', activity?.budgetedUnits === undefined ? '' : String(activity.budgetedUnits))}
            </div>
          </section>
          {context ? (
            <section className="block">
              <h3 className="block__title">
                <Icon name="folder" size={18} /> Drawing revisions
              </h3>
              <table className="block-table" aria-label="Drawing revisions">
                <thead>
                  <tr>
                    <th>Revision</th>
                    <th>Status</th>
                    <th>Registered</th>
                    <th>Counts for release</th>
                  </tr>
                </thead>
                <tbody>
                  {context.revisions.length === 0 ? (
                    <tr>
                      <td colSpan={4}>{`${details.drawingRef} has no revision`}</td>
                    </tr>
                  ) : (
                    context.revisions.map((r, i) => (
                      <tr key={r.revision}>
                        <td>{`${details.drawingRef} Rev ${r.revision}${i === 0 ? ' (latest)' : ''}`}</td>
                        <td>{r.status}</td>
                        <td>{showDate(r.registeredAt)}</td>
                        <td>{r.countsForRelease ? 'Yes · approved' : 'No'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          ) : null}
          {overview ? (
            <section className="block">
              <h3 className="block__title">
                <Icon name="cube" size={18} /> Materials and reservations
              </h3>
              <table className="block-table" aria-label="Materials and reservations">
                <thead>
                  <tr>
                    <th>Material</th>
                    <th>Phase</th>
                    <th>Reserved for drawing</th>
                    <th>Traceability No.</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.materials.map((m, i) => {
                    const reservation = context?.reservations.find((r) => r.materialRef === m.materialRef);
                    return (
                      <tr key={`${m.materialRef}-${i}`}>
                        <td>{m.materialRef}</td>
                        <td>{phaseName(m.phase)}</td>
                        <td>{context ? (reservation ? 'Yes' : 'No') : '–'}</td>
                        <td>{reservation?.traceabilityNumber ?? '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ) : null}
        </div>
        <ChecksAside checks={checks} />
      </div>
    </TaskScreenShell>
  );
}
