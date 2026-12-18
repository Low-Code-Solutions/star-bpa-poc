import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { QueryStatus } from '@/components/common/StateView';
import { reopenWeek } from '@/features/progress/services/progressService';
import type { Api } from '@/services/apiClient';
import type { WorkPackDetail } from '@/types/api';
import { showDate, showInstantDate } from '@/utils/dates';
import { useWorkPackHistory } from '../../hooks/useWorkPackHistory';

export const EMPTY = '–';
export const two = (value?: number | null) => (value == null ? EMPTY : Number(value).toFixed(2));

/** The Overview tab (BPA-73): phases and man-hours, materials, the schedule and the print (shown as a date, no PDF button: the page stays read only). */
export function OverviewTab({ detail }: { detail: WorkPackDetail }) {
  const { overview } = detail;
  const total = overview.phases.reduce((sum, p) => sum + Number(p.manhours), 0);
  return (
    <>
      <table className="sign-table" aria-label="Phases and man-hours">
        <thead>
          <tr>
            <th>Phase</th>
            <th>Man-hours</th>
          </tr>
        </thead>
        <tbody>
          {overview.phases.map((p) => (
            <tr key={p.phase}>
              <td>{p.phase}</td>
              <td>{two(p.manhours)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th>Total</th>
            <th>{total.toFixed(2)}</th>
          </tr>
        </tfoot>
      </table>
      <h4>Materials</h4>
      {overview.materials.length === 0 ? (
        <p>No materials</p>
      ) : (
        <ul>
          {overview.materials.map((m) => (
            <li key={`${m.materialRef}-${m.phase}`}>{`${m.materialRef} (${m.phase})`}</li>
          ))}
        </ul>
      )}
      <h4>Schedule</h4>
      <p>
        {overview.schedule
          ? `Planned ${showDate(overview.schedule.plannedStartDate)} to ${showDate(overview.schedule.plannedEndDate)}, scheduled by ${overview.schedule.scheduledBy}`
          : 'Not scheduled yet'}
      </p>
      <h4>Workpack print</h4>
      <p>{overview.print ? `Printed ${showInstantDate(overview.print.generatedAt)}` : 'Not printed yet'}</p>
    </>
  );
}

/** The Workers tab (BPA-73): the assigned Workers, with "Hours loaded; not removed" for a Worker kept with hours booked (BPA-13). */
export function WorkersTab({ detail }: { detail: WorkPackDetail }) {
  if (detail.workers.length === 0) {
    return <p>No Workers assigned yet</p>;
  }
  return (
    <table className="sign-table" aria-label="Workers">
      <thead>
        <tr>
          <th>Badge No</th>
          <th>Name</th>
          <th>Role</th>
          <th>Estimated hours</th>
          <th>Hour Journal</th>
          <th>Time sheet</th>
          <th>Note</th>
        </tr>
      </thead>
      <tbody>
        {detail.workers.map((w) => (
          <tr key={w.badgeNo}>
            <td>{w.badgeNo}</td>
            <td>{w.workerName}</td>
            <td>{w.role ?? EMPTY}</td>
            <td>{two(w.estimatedHours)}</td>
            <td>{w.journalStatus ?? EMPTY}</td>
            <td>{w.timesheetStatus ?? EMPTY}</td>
            <td>{w.hoursLoadedNotRemoved ? 'Hours loaded; not removed' : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const STEPS: Record<string, string> = { Timekeeper: 'Timekeeper', ProductionSupervisor: 'Production Supervisor', Ppc: 'PPC' };

/** The Hours tab (BPA-73): every line with its status and, while its submission waits, the approval step; the total leaves the Rejected lines out. */
export function HoursTab({ detail }: { detail: WorkPackDetail }) {
  const { lines, totalHours } = detail.hours;
  if (lines.length === 0) {
    return <p>No hours booked yet</p>;
  }
  return (
    <>
      <table className="sign-table" aria-label="Hours">
        <thead>
          <tr>
            <th>Badge No</th>
            <th>Work date</th>
            <th>Phase</th>
            <th>Hours</th>
            <th>Status</th>
            <th>Waiting at</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={`${l.badgeNo}-${l.workDate}-${l.phase}`}>
              <td>{l.badgeNo}</td>
              <td>{showDate(l.workDate)}</td>
              <td>{l.phase}</td>
              <td>{two(l.hours)}</td>
              <td>{l.status}</td>
              <td>{l.step ? STEPS[l.step] : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <strong>{`Total: ${two(totalHours)} h`}</strong> (Rejected lines are not counted)
      </p>
    </>
  );
}

/**
 * The Progress tab (BPA-73): each week the Work Pack has a progress row: status, reported and approved %, the Earned man-hours of its activity, retractions. BPA-83: for the
 * project-manager group a Locked week has a "Reopen week" button that asks for a reason and posts it (ASSUMPTION for the labels); the backend decides (the setting, the group, the
 * reason, the status) and its text is shown. A reopen applies to the whole week, not only this Work Pack, and the screen says so.
 */
export function ProgressTab({
  detail,
  api,
  workpackNumber,
  canReopen = false,
}: {
  detail: WorkPackDetail;
  api?: Api;
  workpackNumber?: string;
  canReopen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [reopening, setReopening] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (detail.progress.length === 0) {
    return <p>No progress recorded yet</p>;
  }
  const actions = canReopen && api !== undefined;

  async function submit(weekEnding: string) {
    if (!api || busy) {
      return;
    }
    setBusy(true);
    setProblem(null);
    const result = await reopenWeek(api, weekEnding, reason);
    setBusy(false);
    if (result.ok) {
      setReopening(null);
      setReason('');
      await queryClient.invalidateQueries({ queryKey: ['workpacks', 'detail', workpackNumber] });
    } else {
      setProblem(result.detail ?? `The week could not be reopened (${result.status})`);
    }
  }

  return (
    <>
      <table className="sign-table" aria-label="Progress">
        <thead>
          <tr>
            <th>Week ending</th>
            <th>Status</th>
            <th>Reported %</th>
            <th>Approved %</th>
            <th>Earned MH (activity)</th>
            <th>Retractions</th>
            {actions ? <th>Action</th> : null}
          </tr>
        </thead>
        <tbody>
          {detail.progress.map((w) => (
            <tr key={w.weekEnding}>
              <td>{showDate(w.weekEnding)}</td>
              <td>{w.periodStatus}</td>
              <td>{two(w.reportedPct)}</td>
              <td>{two(w.approvedPct)}</td>
              <td>{two(w.earnedManhours)}</td>
              <td>
                {w.retractions.length === 0
                  ? EMPTY
                  : w.retractions.map((r) => `${r.reason} (${r.decision ?? 'open'})`).join('; ')}
              </td>
              {actions ? (
                <td>
                  {w.periodStatus === 'Locked' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReopening(w.weekEnding);
                        setProblem(null);
                      }}
                    >
                      Reopen week
                    </button>
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {actions && reopening ? (
        <form
          aria-label="Reopen week"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(reopening);
          }}
        >
          <p>Reopening week ending {showDate(reopening)} reopens the whole week, not only this Work Pack.</p>
          <label>
            Reason
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <button type="submit" disabled={busy}>
            Reopen
          </button>
          <button
            type="button"
            onClick={() => {
              setReopening(null);
              setReason('');
              setProblem(null);
            }}
          >
            Cancel
          </button>
          <ErrorMessage text={problem} />
        </form>
      ) : null}
    </>
  );
}

/** The History tab (BPA-73): the audit log of the Work Pack and its records, and the drawing notices, newest first, a page at a time ("Show more" reads, it changes nothing). */
export function HistoryTab({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const history = useWorkPackHistory(api, workpackNumber, true);
  if (history.isPending || history.isError) {
    return <QueryStatus query={history} cards={1} />; // BPA-137: the loading and error states
  }
  const items = history.data.pages.flatMap((p) => p.items);
  if (items.length === 0) {
    return <p>No history yet</p>;
  }
  return (
    <>
      <table className="sign-table" aria-label="History">
        <thead>
          <tr>
            <th>When</th>
            <th>Who</th>
            <th>Record</th>
            <th>Column</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {items.map((h, i) => (
            <tr key={`${h.at}-${i}`}>
              <td>{showInstantDate(h.at)}</td>
              {h.kind === 'Notice' ? (
                <>
                  <td>{h.notice?.recipientUsername}</td>
                  <td>Drawing notice</td>
                  <td>{h.notice?.channel}</td>
                  <td>{`${h.notice?.drawingRef} revision ${h.notice?.revision}`}</td>
                </>
              ) : (
                <>
                  <td>{h.username}</td>
                  <td>{h.tableName}</td>
                  <td>{h.columnName}</td>
                  <td>{`${h.oldValue ?? EMPTY} → ${h.newValue ?? EMPTY}`}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {history.hasNextPage ? (
        <button type="button" onClick={() => history.fetchNextPage()} disabled={history.isFetchingNextPage}>
          Show more
        </button>
      ) : null}
    </>
  );
}

const hoursText = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(2)} h`;

/**
 * The "Hours summary" side widget of the prototype (BPA-148, Ahsan, 17 Dec 2026), under "Open tasks": Estimated, Earned (with the approved %), Approved actual and Waiting for approval,
 * each with a coloured dot. Same figures as the tiles above (HoursSummary); it only adds the side view.
 */
export function HoursSummaryPanel({ detail }: { detail: WorkPackDetail }) {
  const sum = (status: string) =>
    detail.hours.lines.filter((l) => l.status === status).reduce((total, l) => total + Number(l.hours), 0);
  const estimated = detail.overview.phases.reduce((total, p) => total + Number(p.manhours), 0);
  const earned = Number(detail.summary.earnedManhours ?? 0);
  const rows: Array<[string, string, string]> = [
    ['Estimated', 'grey', hoursText(estimated)],
    ['Earned', 'blue', `${hoursText(earned)} · ${Math.round(Number(detail.summary.approvedPct ?? 0))}%`],
    ['Approved actual', 'dark', hoursText(sum('Approved'))],
    ['Waiting for approval', 'amber', hoursText(sum('Submitted'))],
  ];
  return (
    <aside aria-label="Hours summary side panel" className="hours-side">
      <h3 className="hours-side__title">Hours summary</h3>
      <dl className="hours-side__list">
        {rows.map(([label, tone, value]) => (
          <div key={label} className="hours-side__row">
            <dt>
              <span className={`hours-side__dot hours-side__dot--${tone}`} aria-hidden="true" />
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

/**
 * The "Hours summary" tiles of the prototype (BPA-146): the man-hours estimated (the phases), the Earned man-hours of the activity, the approved actual hours (the Approved lines) and the hours that
 * wait for approval (the Submitted lines). Draft, Returned and Rejected lines are in neither of the last two.
 */
export function HoursSummary({ detail }: { detail: WorkPackDetail }) {
  const sum = (status: string) =>
    detail.hours.lines.filter((l) => l.status === status).reduce((total, l) => total + Number(l.hours), 0);
  const estimated = detail.overview.phases.reduce((total, p) => total + Number(p.manhours), 0);
  const tiles: Array<[string, string]> = [
    ['Estimated', two(estimated)],
    ['Earned', two(detail.summary.earnedManhours)],
    ['Approved actual', two(sum('Approved'))],
    ['Waiting for approval', two(sum('Submitted'))],
  ];
  return (
    <section aria-label="Hours summary" className="hours-summary">
      {tiles.map(([label, value]) => (
        <div key={label} className="hours-tile">
          <span className="hours-tile__label">{label}</span>
          <strong className="hours-tile__value">{value}</strong>
        </div>
      ))}
    </section>
  );
}
