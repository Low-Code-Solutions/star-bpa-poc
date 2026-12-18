import { Icon } from '@/components/common/Icon';
import type { Api } from '@/services/apiClient';
import type { WorkPackDetail } from '@/types/api';
import { showDate } from '@/utils/dates';
import { WorkPackBlocks } from '@/features/timesheets/components/HoursReview/HoursReview';
import { EMPTY } from './tabs';

const STEPS: Record<string, string> = {
  Timekeeper: 'Timekeeper',
  ProductionSupervisor: 'Production Supervisor',
  Ppc: 'PPC Team',
};
const IN_APPROVAL = 'Waiting for approval';

const hours = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} h`;
const sumOf = (lines: WorkPackDetail['hours']['lines']) => lines.reduce((t, l) => t + Number(l.hours), 0);

/** What a line says about its place in the approval: Approved, or "Waiting for approval" with the step, or its own status (Draft, Returned, Rejected). */
function lineState(l: WorkPackDetail['hours']['lines'][number]): string {
  return l.status === 'Submitted'
    ? l.step
      ? `${IN_APPROVAL} · ${STEPS[l.step]}`
      : IN_APPROVAL
    : l.status === 'Draft'
      ? 'Booked'
      : l.status;
}

/**
 * The Work Pack in progress as one page, as docs/ui-prototype draws it (BPA-148, Ahsan, 17 Dec 2026): the read-only blocks of the task screens, Progress by week, Estimate, earned and actual by phase,
 * Hour Journal lines (one per Worker) and Time sheets. ASSUMPTIONs: the Earned of a phase is the Work Pack's approved % of the phase estimate (Earned MH is kept per activity); "Position" is the Worker's role
 * and "Designation" stands for the prototype's Employee Type (the detail read does not carry the agency flag); a time sheet row is one Worker's day, as no time sheet number is held.
 */
export function InProgressSections({
  api,
  workpackNumber,
  detail,
}: {
  api: Api;
  workpackNumber: string;
  detail: WorkPackDetail;
}) {
  const { lines } = detail.hours;
  const pct = Number(detail.summary.approvedPct ?? 0);
  const perWorker = detail.workers.map((w) => {
    const mine = lines.filter((l) => l.badgeNo === w.badgeNo);
    return {
      w,
      booked: sumOf(mine.filter((l) => l.status !== 'Rejected')),
      approved: sumOf(mine.filter((l) => l.status === 'Approved')),
    };
  });
  const days = new Map<string, { badgeNo: string; workDate: string; hours: number; states: Set<string> }>();
  for (const l of lines) {
    const key = `${l.badgeNo}|${l.workDate}`;
    const day = days.get(key) ?? { badgeNo: l.badgeNo, workDate: l.workDate, hours: 0, states: new Set<string>() };
    day.hours += Number(l.hours);
    day.states.add(lineState(l));
    days.set(key, day);
  }
  return (
    <>
      <WorkPackBlocks api={api} workpackNumber={workpackNumber} />
      <section className="block" aria-label="Progress by week">
        <h3 className="block__title">
          <Icon name="chart" size={18} /> Progress by week
        </h3>
        <table className="block-table" aria-label="Progress by week table">
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Approved %</th>
              <th scope="col">Earned</th>
              <th scope="col">Week status</th>
            </tr>
          </thead>
          <tbody>
            {detail.progress.length === 0 ? (
              <tr>
                <td colSpan={4}>No progress recorded yet</td>
              </tr>
            ) : (
              detail.progress.map((w) => (
                <tr key={w.weekEnding}>
                  <td>{showDate(w.weekEnding)}</td>
                  <td>{`${Math.round(Number(w.approvedPct ?? 0))}%`}</td>
                  <td>{w.earnedManhours == null ? EMPTY : hours(Number(w.earnedManhours))}</td>
                  <td>{w.periodStatus === 'Locked' ? 'Locked' : 'Waiting for approval'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      <section className="block" aria-label="Estimate, earned and actual by phase">
        <h3 className="block__title">
          <Icon name="chart" size={18} /> Estimate, earned and actual by phase
        </h3>
        <table className="block-table" aria-label="Phases">
          <thead>
            <tr>
              <th scope="col">Phase</th>
              <th scope="col">Estimated</th>
              <th scope="col">Earned</th>
              <th scope="col">Approved actual</th>
            </tr>
          </thead>
          <tbody>
            {detail.overview.phases.map((p) => (
              <tr key={p.phase}>
                <td>{p.phase}</td>
                <td>{hours(Number(p.manhours))}</td>
                <td>{hours((Number(p.manhours) * pct) / 100)}</td>
                <td>{hours(sumOf(lines.filter((l) => l.phase === p.phase && l.status === 'Approved')))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="block" aria-label="Hour Journal lines">
        <h3 className="block__title">
          <Icon name="clock" size={18} /> Hour Journal lines (one per Worker)
        </h3>
        <table className="block-table" aria-label="Hour Journal lines table">
          <thead>
            <tr>
              <th scope="col">Badge No</th>
              <th scope="col">Name</th>
              <th scope="col">Position</th>
              <th scope="col">Designation</th>
              <th scope="col">Hours booked</th>
              <th scope="col">Approved</th>
            </tr>
          </thead>
          <tbody>
            {perWorker.length === 0 ? (
              <tr>
                <td colSpan={6}>No Workers assigned yet</td>
              </tr>
            ) : (
              perWorker.map(({ w, booked, approved }) => (
                <tr key={w.badgeNo}>
                  <td>{w.badgeNo}</td>
                  <td>{w.workerName}</td>
                  <td>{w.role ?? EMPTY}</td>
                  <td>{w.designation ?? EMPTY}</td>
                  <td>{hours(booked)}</td>
                  <td>{hours(approved)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      <section className="block" aria-label="Time sheets">
        <h3 className="block__title">
          <Icon name="clock" size={18} /> Time sheets
        </h3>
        <div className="block-table-scroll">
          <table className="block-table" aria-label="Time sheets table">
            <thead>
              <tr>
                <th scope="col">Badge No</th>
                <th scope="col">Work date</th>
                <th scope="col">Hours</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {days.size === 0 ? (
                <tr>
                  <td colSpan={4}>No hours booked yet</td>
                </tr>
              ) : (
                [...days.values()].map((d) => (
                  <tr key={`${d.badgeNo}-${d.workDate}`}>
                    <td>{d.badgeNo}</td>
                    <td>{showDate(d.workDate)}</td>
                    <td>{hours(d.hours)}</td>
                    <td>{[...d.states].join(', ')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
