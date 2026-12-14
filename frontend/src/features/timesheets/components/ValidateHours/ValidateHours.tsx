import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { useActivities } from '@/features/reference-data';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { stageOf } from '@/features/workpacks/components/WorkPackDetail/stage';
import { useReleaseContext } from '@/features/workpacks/hooks/useReleaseContext';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import type { HoursSubmissionLine } from '@/types/api';
import { DAILY_HOURS_LIMIT } from '@/utils/constants';
import { showDate } from '@/utils/dates';
import { hoursDecisionMessages, type HoursDecision } from '../../hoursDecisionMessages';
import { lineMessages } from '../../lineMessages';
import { amendLine, getHoursSubmission } from '../../services/hoursSubmissionService';

/**
 * BPA-53: the Validate hours task screen (UserTask_ValidateHours) on the shared TaskScreenShell. The Timekeeper sees the hours the Supervisor sent for the
 * Work Pack (read through GET /api/v1/hours-submissions/{id}; the task gives the id as hoursSubmissionId), may amend a line's hours on request with a
 * reason (at most 250 characters, FRD-5-12 §5.12.5.5; the backend checks the budget again and its message is shown as it is), and validates the hours
 * or returns them with a reason. The decision and the reason are checked here and again by the backend (09 S14). Variable names: the bpa.tasks
 * write allow-list (hoursDecision, hoursReason).
 * BPA-148 (Ahsan, 14 Dec 2026): drawn as the prototype's Timekeeper screen: header with the Work Pack and the work date, the Hours block (Badge No., Worker, Position, Phase, Hours),
 * the read-only Work Pack, Project and activity, Drawing revisions and Materials blocks, the Checks aside, one Reason box and four buttons (Validate, Return to Supervisor, Amend hours,
 * Cancel) in place of the radio buttons. "Amend hours" shows an Amend button on each line. Texts that are not in the story are ASSUMPTIONs.
 */
const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);
const fact = (label: string, value: string) => (
  <div key={label}>
    <span>{label}</span>
    <strong>{value || '–'}</strong>
  </div>
);

export function ValidateHours({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [workpackNumber, setWorkpackNumber] = useState('');
  const [submissionId, setSubmissionId] = useState('');
  // the button pressed (read at the submit that follows the click, so a ref, not state)
  const decision = useRef<HoursDecision>('');
  const [reason, setReason] = useState('');
  const [amendMode, setAmendMode] = useState(false);
  const [amending, setAmending] = useState<HoursSubmissionLine | null>(null);
  const [hours, setHours] = useState('');
  const [amendReason, setAmendReason] = useState('');
  const [amendMessages, setAmendMessages] = useState<string[]>([]);
  const queryClient = useQueryClient();
  const submission = useQuery({
    queryKey: ['hours-submission', submissionId],
    queryFn: () => getHoursSubmission(api, submissionId),
    enabled: submissionId !== '',
  });
  const workPack = useWorkPack(api, workpackNumber);
  const detail = workPack.data && 'detail' in workPack.data ? workPack.data.detail : null;
  const context = useReleaseContext(api, workpackNumber).data ?? null;
  const activities = useActivities(api);

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWorkpackNumber(task.workpackNumber ?? '');
    setSubmissionId(typeof v.hoursSubmissionId === 'string' ? v.hoursSubmissionId : '');
  }

  function startAmend(line: HoursSubmissionLine) {
    setAmending(line);
    setHours(String(line.hours));
    setAmendReason('');
    setAmendMessages([]);
  }

  async function saveAmendment() {
    if (!amending) {
      return;
    }
    const found = lineMessages(hours, '', '');
    if (amendReason.trim() === '') {
      found.push('Reason is required');
    } else if (amendReason.trim().length > 250) {
      found.push('Reason can be at most 250 characters');
    }
    setAmendMessages(found);
    if (found.length > 0) {
      return;
    }
    const result = await amendLine(api, amending.id, { hours: Number(hours), reason: amendReason.trim() });
    if (result.ok) {
      await queryClient.invalidateQueries({ queryKey: ['hours-submission', submissionId] });
      setAmending(null);
    } else {
      setAmendMessages([result.detail ?? `The amendment could not be saved (${result.status})`]);
    }
  }

  const lines = submission.data?.lines ?? [];
  const people = new Map((detail?.workers ?? []).map((w) => [w.badgeNo, w]));
  const total = lines.reduce((sum, l) => sum + l.hours, 0);
  const workDate = lines.map((l) => l.workDate).sort()[lines.length - 1];
  const waiting = submission.data
    ? Math.max(0, Math.floor((Date.now() - Date.parse(submission.data.submittedAt)) / 3_600_000))
    : 0;
  const perDay = new Map<string, number>();
  lines.forEach((l) => perDay.set(`${l.badgeNo}|${l.workDate}`, (perDay.get(`${l.badgeNo}|${l.workDate}`) ?? 0) + l.hours));
  const over = [...perDay.entries()]
    .filter(([, h]) => h > DAILY_HOURS_LIMIT)
    .map(([k]) => people.get(k.split('|')[0])?.workerName ?? k.split('|')[0]);
  const checks: CheckItem[] = [
    { label: 'Next round', state: 'pass', detail: 'Lines booked after sending wait for the next round' },
    { label: 'Within phase budget', state: 'pass', detail: 'Checked at booking' },
    {
      label: 'Daily limit',
      state: over.length === 0 ? 'pass' : 'fail',
      detail: over.length === 0 ? `No Worker over ${DAILY_HOURS_LIMIT} h` : `${over.join(', ')} over ${DAILY_HOURS_LIMIT} h`,
    },
    { label: 'Waiting time', state: 'pass', detail: `${waiting} h` },
  ];
  const summary = detail?.summary;
  const activity = activities.find((x) => x.activityRef === summary?.activityRef);
  const reservedOf = (materialRef: string) => context?.reservations.find((r) => r.materialRef === materialRef);
  const shown = (iso?: string) => (iso ? showDate(iso) : '');

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Validate hours"
      icon="clock"
      subtitle={[`Round ${submission.data?.roundNo ?? '–'}`, workpackNumber, shown(workDate), `waiting ${waiting} h`]
        .filter(Boolean)
        .join(' · ')}
      onDone={onDone}
      onLoaded={loaded}
      check={() => hoursDecisionMessages(decision.current, reason)}
      variables={() =>
        decision.current === 'Returned'
          ? { hoursDecision: 'Returned', hoursReason: reason.trim() }
          : { hoursDecision: decision.current }
      }
      actions={
        <>
          <Button
            type="submit"
            className="button--primary"
            onClick={() => {
              decision.current = 'Validated';
            }}
          >
            Validate
          </Button>
          <Button
            type="submit"
            className="button--warn"
            onClick={() => {
              decision.current = 'Returned';
            }}
          >
            Return to Supervisor
          </Button>
          <Button onClick={() => setAmendMode((on) => !on)}>Amend hours</Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Hours sent" className="block">
            <h3 className="block__title">
              <Icon name="clock" size={18} /> {`Hours · ${total} h`}
            </h3>
            <table className="block-table" aria-label="Hours sent table">
              <thead>
                <tr>
                  <th scope="col">Badge No.</th>
                  <th scope="col">Worker</th>
                  <th scope="col">Position</th>
                  <th scope="col">Phase</th>
                  <th scope="col">Hours</th>
                  {amendMode && <th scope="col">Amend</th>}
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id}>
                    <td>{l.badgeNo}</td>
                    <td>{people.get(l.badgeNo)?.workerName ?? '–'}</td>
                    <td>{people.get(l.badgeNo)?.role ?? '–'}</td>
                    <td>{phaseName(l.phase)}</td>
                    <td>{`${l.hours} h`}</td>
                    {amendMode && (
                      <td>
                        <Button
                          aria-label={`Amend ${l.badgeNo} ${showDate(l.workDate)} ${l.phase}`}
                          onClick={() => startAmend(l)}
                        >
                          Amend
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {amending && (
            <section
              aria-label="Amend hours"
              className="context-panel"
              // Enter in a field must not submit the task form
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                  e.preventDefault();
                }
              }}
            >
              <h3>{`${amending.badgeNo} ${showDate(amending.workDate)} ${amending.phase}`}</h3>
              <ErrorMessage messages={amendMessages} />
              <Field label="Hours" className="field--number">
                <input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
              </Field>
              <Field label="Reason for amending">
                <input value={amendReason} onChange={(e) => setAmendReason(e.target.value)} />
              </Field>
              <Button className="button--primary" onClick={() => void saveAmendment()}>
                Save amendment
              </Button>
              <Button onClick={() => setAmending(null)}>Cancel</Button>
            </section>
          )}
          <section aria-label="Work Pack details" className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Work Pack
            </h3>
            <div className="kv-grid">
              {fact('Work Pack', workpackNumber)}
              {fact('Status', summary?.status ?? '')}
              {fact('Stage', summary ? stageOf(summary, !!detail?.overview.print) : '')}
              {fact('Estimate', summary?.estimatedHours !== undefined ? `${summary.estimatedHours} h` : '')}
              {fact('Department', summary?.departmentRef ?? '')}
              {fact('Date to complete', shown(detail?.overview.completionDate))}
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="folder" size={18} /> Project and activity · read only from D365 F&amp;O
            </h3>
            <div className="kv-grid">
              {fact('Project', `${summary?.projectRef ?? ''}${context?.projectName ? ` ${context.projectName}` : ''}`.trim())}
              {fact('Job Code', activity?.jobCodeRef ?? '')}
              {fact('WBS', activity?.wbsRef ?? '')}
              {fact('Activity', activity ? `${activity.activityRef} ${activity.activityName}` : (summary?.activityRef ?? ''))}
              {fact('FAC CRPO', activity?.facCrpo ?? '')}
              {fact('FAC Type · Name', [activity?.facType, activity?.facName].filter(Boolean).join(' · '))}
              {fact('Discipline', activity?.discipline ?? summary?.discipline ?? '')}
              {fact('CBS', context?.cbsCode ?? '')}
              {fact(
                'Baseline',
                activity?.baselineStart && activity.baselineEnd
                  ? `${showDate(activity.baselineStart)} – ${showDate(activity.baselineEnd)}`
                  : '',
              )}
              {fact('Budgeted units', activity?.budgetedUnits !== undefined ? String(activity.budgetedUnits) : '')}
            </div>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="folder" size={18} /> Drawing revisions · read only from D365 Document Control
            </h3>
            <table className="block-table" aria-label="Drawing revisions">
              <thead>
                <tr>
                  <th scope="col">Revision</th>
                  <th scope="col">Status</th>
                  <th scope="col">Registered</th>
                  <th scope="col">Counts for release</th>
                </tr>
              </thead>
              <tbody>
                {(context?.revisions ?? []).map((r, i) => (
                  <tr key={r.revision}>
                    <td>{`${context?.drawingRef} Rev ${r.revision}${i === 0 ? ' (latest)' : ''}`}</td>
                    <td>{r.status}</td>
                    <td>{showDate(r.registeredAt)}</td>
                    <td>{r.countsForRelease ? 'Yes · approved' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="block">
            <h3 className="block__title">
              <Icon name="cube" size={18} /> Materials and reservations · read only from D365 F&amp;O
            </h3>
            <table className="block-table" aria-label="Materials">
              <thead>
                <tr>
                  <th scope="col">Material</th>
                  <th scope="col">Phase</th>
                  <th scope="col">Reserved for drawing</th>
                  <th scope="col">Traceability No.</th>
                </tr>
              </thead>
              <tbody>
                {(detail?.overview.materials ?? []).map((m, i) => {
                  const reservation = reservedOf(m.materialRef);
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
          <Field label="Reason (required to return or reject)">
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </Field>
        </div>
        <ChecksAside checks={checks} />
      </div>
    </TaskScreenShell>
  );
}
