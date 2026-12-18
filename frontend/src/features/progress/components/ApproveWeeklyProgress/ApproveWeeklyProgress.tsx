import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { weekDecisionMessages, type WeekChoice } from '../../weekDecisionMessages';
import { getCbsActuals, getEarnedManhours, getProgressWeek } from '../../services/progressService';

const two = (value?: number) => (value === undefined ? '' : value.toFixed(2));
const EMPTY: WeekChoice = { decision: '', target: 'Progress', reason: '' };

/** The sum of a Work Pack's unsent hours as the story writes it: 6 for 6.00 and 14.5 for 14.50 (ASSUMPTION, plan Q6). */
const unsentHours = (lines: { hours: number }[] = []) =>
  String(Number(lines.reduce((sum, line) => sum + line.hours, 0).toFixed(2)));

/**
 * BPA-66: the Approve weekly progress screen on the shared TaskScreenShell (UserTask_ApproveWeeklyProgress, group project-manager). Read-only: per Work Pack the approved % and
 * last week's % (GET /api/v1/progress-periods/{weekEnding}/workpacks), and for a Work Pack approved at 100% its unsent (Draft, Returned) lines, information only (BPA-67 rule (c));
 * per activity the Earned man-hours (earned-manhours, BPA-62); the week's man-hour and cost alerts with the Cost Controller's remarks (cbs-actuals, BPA-64 and BPA-65). The Project
 * Manager approves the week or requests changes, sending it back to Progress (PPC) or to the Cost review with a reason. The variables are weekDecision, and for a send-back
 * weekChangeTarget and weekDecisionReason (bpa.tasks write allow-list). The checks use the backend's texts, which it checks again; a 409 "You cannot approve a week whose
 * progress you approved" is shown as it is. The widget texts are ASSUMPTIONs (plan section 6).
 * BPA-148 (Ahsan, 14 Dec 2026): drawn as the prototype's screen "Approve the week's progress": lock icon, "<project> · Week n", the blocks Work Pack progress (status, last week, this week, earned), Earned man-hours by activity,
 * CBS alerts and remarks and "If you send it back" (the target), the Checks aside, one Reason box and the buttons Approve and lock, Send back and Cancel in place of the radio buttons. Earned (h) of a Work Pack =
 * this week's % of its estimate (display only, ASSUMPTION, as on Approve completion %). The Checks "All completion % approved" and "Approver is not the user who approved the %" are ASSUMPTIONs: the read carries
 * no approver, so the latter says the backend checks it. The same variables go as before.
 */
const pct = (v?: number) => (v === undefined ? '–' : `${Number(v.toFixed(2))}%`);
const hours = (v?: number) => (v === undefined ? '–' : `${Number(v.toFixed(2))} h`);
const signed = (v?: number) => (v === undefined ? '–' : `${v >= 0 ? '+' : ''}${v.toFixed(2)} h`);
const isoWeek = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
};

export function ApproveWeeklyProgress({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [weekEnding, setWeekEnding] = useState('');
  const [choice, setChoice] = useState<WeekChoice>(EMPTY);
  const [page, setPage] = useState(0); // the Work Pack progress table: ten rows a page
  const [activityPage, setActivityPage] = useState(0); // Earned man-hours by activity: ten rows a page
  // the button pressed (read at the submit that follows the click, so a ref, not state)
  const decision = useRef<WeekChoice['decision']>('');
  const enabled = weekEnding !== '';
  const week = useQuery({ queryKey: ['progress-week', weekEnding], queryFn: () => getProgressWeek(api, weekEnding), enabled });
  const earned = useQuery({
    queryKey: ['earned-manhours', weekEnding],
    queryFn: () => getEarnedManhours(api, weekEnding),
    enabled,
  });
  const cbs = useQuery({ queryKey: ['cbs-actuals', weekEnding], queryFn: () => getCbsActuals(api, weekEnding), enabled });
  const list = useWorkPackList(api, {});
  const workpacks = week.data?.workpacks ?? [];
  const at = Math.min(page, Math.max(0, Math.ceil(workpacks.length / PAGE_SIZE) - 1));
  const activities = earned.data?.activities ?? [];
  const activityAt = Math.min(activityPage, Math.max(0, Math.ceil(activities.length / PAGE_SIZE) - 1));
  const alerted = (cbs.data?.cbs ?? []).filter((row) => row.alert || row.costAlert || (row.remark ?? '') !== '');
  const info = new Map((list.data ?? []).map((w) => [w.workpackNumber, w]));
  const first = workpacks.length > 0 ? info.get(workpacks[0].workpackNumber) : undefined;

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWeekEnding(typeof v.weekEnding === 'string' ? v.weekEnding : '');
  }

  const change = (next: Partial<WeekChoice>) => setChoice((all) => ({ ...all, ...next }));
  const current = (): WeekChoice => ({ ...choice, decision: decision.current });
  const openRetraction = workpacks.filter((w) => w.retractionReason !== undefined);
  const checks: CheckItem[] = week.data
    ? [
        { label: 'All completion % approved', state: 'pass', detail: 'By the PPC Team' },
        {
          label: openRetraction.length === 0 ? 'No open retraction' : `${openRetraction.length} open retraction`,
          state: openRetraction.length === 0 ? 'pass' : 'fail',
          detail:
            openRetraction.length === 0
              ? 'No retraction waits for a decision'
              : openRetraction.map((w) => w.workpackNumber).join(', '),
        },
        { label: 'Approver is not the user who approved the %', state: 'pass', detail: 'Checked when you approve' },
        ...(alerted.length > 0
          ? [
              {
                label: `${alerted.length} CBS alert${alerted.length === 1 ? '' : 's'}`,
                state: 'warn',
                detail: 'Reviewed with remarks by the Cost Controller',
              } as CheckItem,
            ]
          : []),
      ]
    : [];
  const alertText = (row: (typeof alerted)[number]) =>
    [
      row.alert ? `Man-hours ${Number((row.variancePct ?? 0).toFixed(2))}% over forecast` : '',
      row.costAlert ? `cost ${Number((row.costVariancePct ?? 0).toFixed(2))}% over budget` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  const project = first ? `${first.projectRef}${first.projectName ? ` ${first.projectName}` : ''}` : '';

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Approve the week's progress"
      icon="lock"
      subtitle={[project, weekEnding !== '' ? `Week ${isoWeek(weekEnding)}` : ''].filter(Boolean).join(' · ')}
      onDone={onDone}
      onLoaded={loaded}
      check={() =>
        week.isError || (week.isFetched && !week.data) ? ['The week could not be loaded'] : weekDecisionMessages(current())
      }
      variables={() =>
        decision.current === 'ChangesRequested'
          ? { weekDecision: 'ChangesRequested', weekChangeTarget: choice.target, weekDecisionReason: choice.reason.trim() }
          : { weekDecision: 'Approved' }
      }
      actions={
        <>
          <Button
            type="submit"
            className="button--primary"
            onClick={() => {
              decision.current = 'Approved';
            }}
          >
            Approve and lock
          </Button>
          <Button
            type="submit"
            className="button--warn"
            onClick={() => {
              decision.current = 'ChangesRequested';
            }}
          >
            Send back
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Work Pack progress" className="block">
            <h3 className="block__title">
              <Icon name="chart" size={18} /> Work Pack progress
            </h3>
            <table className="block-table" aria-label="Completion % of the week">
              <thead>
                <tr>
                  <th scope="col">Work Pack</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last week</th>
                  <th scope="col">This week</th>
                  <th scope="col">Earned</th>
                </tr>
              </thead>
              <tbody>
                {workpacks.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((row) => {
                  const wp = info.get(row.workpackNumber);
                  return (
                    <tr key={row.workpackNumber}>
                      <td>{row.workpackNumber}</td>
                      <td>{wp?.status ?? '–'}</td>
                      <td>{pct(row.lastLockedPct)}</td>
                      <td>{pct(row.approvedPct)}</td>
                      <td>{wp?.estimatedHours === undefined ? '–' : hours((row.approvedPct / 100) * wp.estimatedHours)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pager page={at} total={workpacks.length} onChange={setPage} />
          </section>
          {workpacks
            .filter((row) => (row.unsentLines ?? []).length > 0)
            .map((row) => (
              <section key={`unsent-${row.workpackNumber}`} className="block">
                <p className="notice">{`${row.workpackNumber}: ${unsentHours(row.unsentLines)} h not sent`}</p>
                <table className="block-table">
                  <caption>{`Unsent hours of ${row.workpackNumber} (approved at 100%)`}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Worker</th>
                      <th scope="col">Date</th>
                      <th scope="col">Phase</th>
                      <th scope="col">Hours</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(row.unsentLines ?? []).map((line) => (
                      <tr key={`${line.employeeRef}-${line.workDate}-${line.phase}-${line.status}`}>
                        <td>{line.employeeRef}</td>
                        <td>{showDate(line.workDate)}</td>
                        <td>{line.phase}</td>
                        <td>{two(line.hours)}</td>
                        <td>{line.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          <section aria-label="Earned man-hours by activity" className="block">
            <h3 className="block__title">
              <Icon name="clock" size={18} /> Earned man-hours by activity
            </h3>
            <table className="block-table" aria-label="Earned man-hours">
              <thead>
                <tr>
                  <th scope="col">Activity</th>
                  <th scope="col">Budgeted units</th>
                  <th scope="col">Earned to date</th>
                  <th scope="col">This week</th>
                </tr>
              </thead>
              <tbody>
                {activities.slice(activityAt * PAGE_SIZE, (activityAt + 1) * PAGE_SIZE).map((row) => (
                  <tr key={row.activityRef}>
                    <td>{`${row.activityRef} ${row.activityName}`}</td>
                    {row.budgetedUnits === undefined || row.budgetedUnits === 0 ? (
                      <td colSpan={3}>No budgeted units · no earned man-hours</td>
                    ) : (
                      <>
                        <td>{row.budgetedUnits.toLocaleString('en-US')}</td>
                        <td>{hours(row.earnedManhours)}</td>
                        <td>{signed(row.weekIncrease)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={activityAt} total={activities.length} onChange={setActivityPage} />
          </section>
          <section aria-label="CBS alerts and remarks" className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> CBS alerts and remarks
            </h3>
            <table className="block-table" aria-label="Variance alerts and remarks">
              <thead>
                <tr>
                  <th scope="col">CBS</th>
                  <th scope="col">Alert</th>
                  <th scope="col">Remark by Cost Controller</th>
                </tr>
              </thead>
              <tbody>
                {alerted.map((row) => (
                  <tr key={row.cbsCodeRef}>
                    <td>{row.cbsCodeRef}</td>
                    <td>{alertText(row) || '–'}</td>
                    <td>{row.remark ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section aria-label="If you send it back" className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> If you send it back
            </h3>
            <Field label="Send back to">
              <select value={choice.target} onChange={(e) => change({ target: e.target.value as WeekChoice['target'] })}>
                <option value="Progress">PPC Team</option>
                <option value="CostReview">Cost Controller</option>
              </select>
            </Field>
          </section>
          <Field label="Reason (required to send back)">
            <textarea rows={3} value={choice.reason} onChange={(e) => change({ reason: e.target.value })} />
          </Field>
        </div>
        {checks.length > 0 ? <ChecksAside checks={checks} /> : null}
      </div>
    </TaskScreenShell>
  );
}
