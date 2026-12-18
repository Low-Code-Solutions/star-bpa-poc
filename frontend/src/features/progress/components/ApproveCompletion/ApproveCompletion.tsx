import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/common/Button';
import { Field } from '@/components/common/Field';
import { Icon } from '@/components/common/Icon';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { WorkPackBlocks } from '@/features/timesheets/components/HoursReview';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import { useReleaseContext } from '@/features/workpacks/hooks/useReleaseContext';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { approvalMessages, entryOf, needsReason, referencePct, type Edit } from '../../approvalMessages';
import { getProgressWeek } from '../../services/progressService';

/**
 * BPA-60: the Approve completion % screen on the shared TaskScreenShell (UserTask_ApproveCompletion, group ppc-team). One row per Work Pack of the week: the
 * reported %, the last locked %, the hours-based % and "Reported by production" (information only, C-E2-10), the FMS actual hours beside the POC approved hours
 * with the difference (information only, BPA-59 (a)), then the approved % (pre-filled by the backend by progress.basis) and a remark, required when the approved
 * % differs from the reported % (or from the last locked % when there is "No report row", D6). Complete task approves the whole week (decision (d)): the variable
 * is completionApprovals, one entry for every row (bpa.tasks write allow-list). The checks use the backend's texts, which it checks again; a 409 "Week ending
 * <date> must be locked first" is shown as it is. BPA-63: where an approved % is below the last locked %, a retraction reason is asked for (the backend then makes the request
 * for the Project Manager), and the Project Manager decline is shown on the row ("Retraction declined: <reason>", plan Q5).
 * BPA-148 (Ahsan, 14 Dec 2026): drawn as the prototype's PPC screen for one Work Pack: head with the Work Pack, project and week number, the read-only Work Pack, Project, Drawing and Materials blocks, "For information"
 * (basis, reported by production, hours-based %, FMS actual hours, approved hours, previous week), "Completion" (last week, this week %, earned man-hours, remark), the Checks aside and the buttons Approve,
 * Request retraction (enabled where a retraction reason is asked for) and Cancel. A week with more than one Work Pack adds a "Work Packs of the week" list above the blocks to choose the Work Pack shown; Approve still
 * approves the whole week (decision (d)) with the same variable. Earned man-hours = this week % of the Work Pack's estimate (ASSUMPTION, display only). The check texts are ASSUMPTIONs.
 */
const isoWeek = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
};
const pctText = (value?: number) => (value === undefined ? '–' : `${value}%`);
const hoursText = (value?: number) => (value === undefined ? '–' : `${value} h`);
const fact = (label: string, value: string) => (
  <div key={label}>
    <span>{label}</span>
    <strong>{value || '–'}</strong>
  </div>
);

export function ApproveCompletion({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [weekEnding, setWeekEnding] = useState('');
  const [notice, setNotice] = useState('');
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [chosen, setChosen] = useState('');
  const [search, setSearch] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [page, setPage] = useState(0);
  const week = useQuery({
    queryKey: ['progress-week', weekEnding],
    queryFn: () => getProgressWeek(api, weekEnding),
    enabled: weekEnding !== '',
  });
  const rows = week.data?.workpacks ?? [];
  const row = rows.find((r) => r.workpackNumber === chosen) ?? rows[0];
  const workPack = useWorkPack(api, row?.workpackNumber ?? '');
  const detail = workPack.data && 'detail' in workPack.data ? workPack.data.detail : null;
  const context = useReleaseContext(api, row?.workpackNumber ?? '').data ?? null;

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWeekEnding(typeof v.weekEnding === 'string' ? v.weekEnding : '');
    // BPA-66: why the Project Manager sent the week back to this screen (read allow-list weekDecision, weekChangeTarget, weekDecisionReason)
    const reason = typeof v.weekDecisionReason === 'string' ? v.weekDecisionReason : '';
    setNotice(
      v.weekDecision === 'ChangesRequested' && v.weekChangeTarget === 'Progress' && reason !== ''
        ? `Week sent back: ${reason}`
        : '',
    );
  }

  const change = (workpack: string, edit: Edit) => setEdits((all) => ({ ...all, [workpack]: { ...all[workpack], ...edit } }));
  const weekNo = weekEnding !== '' ? isoWeek(weekEnding) : undefined;
  const entry = row ? entryOf(row, edits[row.workpackNumber]) : undefined;
  const pct = entry ? Number(entry.pctText) : 0;
  const changed = (r: (typeof rows)[number]) => Number(entryOf(r, edits[r.workpackNumber]).pctText) !== r.lastLockedPct;
  const q = search.trim().toLowerCase();
  const listed = rows.filter((r) => (!changedOnly || changed(r)) && (q === '' || r.workpackNumber.toLowerCase().includes(q)));
  const at = Math.min(page, Math.max(0, Math.ceil(listed.length / PAGE_SIZE) - 1));
  const changedCount = rows.filter(changed).length;
  const asked = rows.some((r) => needsReason(r, entryOf(r, edits[r.workpackNumber]).pctText));
  const subtitle = [
    rows.length === 1 ? row?.workpackNumber : rows.length > 1 ? `${rows.length} Work Packs` : undefined,
    rows.length === 1 ? context?.projectName : undefined,
    weekNo !== undefined ? `Week ${weekNo}` : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
  const checks: CheckItem[] =
    row && entry
      ? [
          { label: 'Previous week locked', state: 'pass', detail: weekNo !== undefined ? `Week ${weekNo - 1}` : '' },
          {
            label: 'Not above 100%',
            state: pct > 100 ? 'fail' : 'pass',
            detail: pct > 100 ? `${entry.pctText}% is above 100%` : 'Completion is 100% or less',
          },
          {
            label: 'Not below last week',
            state: pct < row.lastLockedPct ? 'warn' : 'pass',
            detail: `Last week ${row.lastLockedPct}%`,
          },
          {
            label: 'Remark',
            state: pct !== referencePct(row) && entry.remark.trim() === '' ? 'fail' : 'pass',
            detail:
              pct !== referencePct(row) && entry.remark.trim() === ''
                ? `Required: differs from the reported ${referencePct(row)}%`
                : 'OK',
          },
        ]
      : [];

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Approve completion %"
      icon="tasks"
      subtitle={subtitle}
      onDone={onDone}
      onLoaded={loaded}
      check={() =>
        week.isError || (week.isFetched && !week.data) ? ['The week could not be loaded'] : approvalMessages(rows, edits)
      }
      variables={() => ({
        completionApprovals: rows.map((r) => {
          const e = entryOf(r, edits[r.workpackNumber]);
          const remark = e.remark.trim();
          const reason = needsReason(r, e.pctText) ? e.reason.trim() : '';
          return {
            workpackNumber: r.workpackNumber,
            approvedPct: Number(e.pctText),
            ...(remark === '' ? {} : { remark }),
            ...(reason === '' ? {} : { retractionReason: reason }),
          };
        }),
      })}
      actions={
        <>
          <Button type="submit" className="button--primary">
            Approve
          </Button>
          <Button type="submit" className="button--warn" disabled={!asked}>
            Request retraction
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      {notice !== '' && <p className="notice notice--return">{notice}</p>}
      <div className="create-grid">
        <div className="create-grid__blocks">
          {rows.length > 1 && (
            <section aria-label="Work Packs of the week" className="block">
              <h3 className="block__title">
                <Icon name="wp" size={18} /> {`Work Packs of the week · week ending ${showDate(weekEnding)}`}
              </h3>
              <div className="approve-list__tools">
                <input
                  type="search"
                  className="list-tools__search"
                  aria-label="Search Work Packs"
                  placeholder="Search Work Pack"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                />
                <label className="approve-list__only">
                  <input
                    type="checkbox"
                    checked={changedOnly}
                    onChange={(e) => {
                      setChangedOnly(e.target.checked);
                      setPage(0);
                    }}
                  />
                  Changed from last week only
                </label>
                <span className="approve-list__count">{`${rows.length} Work Packs · ${changedCount} changed`}</span>
              </div>
              <table className="block-table approve-list">
                <thead>
                  <tr>
                    <th scope="col">Work Pack</th>
                    <th scope="col">Last week</th>
                    <th scope="col">This week</th>
                    <th scope="col">Reported by production</th>
                    <th scope="col">Retraction</th>
                  </tr>
                </thead>
                <tbody>
                  {listed.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((r) => {
                    const e = entryOf(r, edits[r.workpackNumber]);
                    return (
                      <tr key={r.workpackNumber} aria-current={r.workpackNumber === row?.workpackNumber ? 'true' : undefined}>
                        <td>
                          <Button
                            className="approve-list__pick"
                            aria-pressed={r.workpackNumber === row?.workpackNumber}
                            onClick={() => setChosen(r.workpackNumber)}
                          >
                            {r.workpackNumber}
                          </Button>
                        </td>
                        <td>{pctText(r.lastLockedPct)}</td>
                        <td>{`${e.pctText}%`}</td>
                        <td>
                          {r.reportedByProductionPct === undefined
                            ? '–'
                            : `Reported by production: ${r.reportedByProductionPct.toFixed(2)}%`}
                        </td>
                        <td>
                          {r.retractionDeclinedReason !== undefined
                            ? 'Declined'
                            : needsReason(r, e.pctText)
                              ? 'Reason needed'
                              : '–'}
                        </td>
                      </tr>
                    );
                  })}
                  {listed.length === 0 && (
                    <tr>
                      <td colSpan={5}>No Work Pack matches your search.</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <Pager page={at} total={listed.length} onChange={setPage} />
            </section>
          )}
          {row && entry && (
            <>
              <section aria-label="Completion" className="block">
                <h3 className="block__title">
                  <Icon name="tasks" size={18} /> {`Completion · ${row.workpackNumber}`}
                </h3>
                <div className="kv-grid kv-grid--fields">
                  <Field label={`Last week (Week ${weekNo !== undefined ? weekNo - 1 : '–'})`}>
                    <input value={`${row.lastLockedPct}%`} readOnly tabIndex={-1} aria-readonly="true" />
                  </Field>
                  <Field label="This week (%)">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={entry.pctText}
                      onChange={(e) => change(row.workpackNumber, { pct: e.target.value })}
                    />
                  </Field>
                  <Field label="Earned man-hours">
                    <input
                      value={`${Math.round(((Number.isFinite(pct) ? pct : 0) / 100) * (detail?.summary.estimatedHours ?? 0) * 100) / 100} h`}
                      readOnly
                      tabIndex={-1}
                      aria-readonly="true"
                    />
                  </Field>
                  <Field label="Remark">
                    <input
                      type="text"
                      value={entry.remark}
                      placeholder={entry.pctText.trim() !== '' && pct !== referencePct(row) ? 'Required' : ''}
                      onChange={(e) => change(row.workpackNumber, { remark: e.target.value })}
                    />
                  </Field>
                  {needsReason(row, entry.pctText) && (
                    <Field label="Retraction reason">
                      <input
                        type="text"
                        value={entry.reason}
                        placeholder="Required"
                        onChange={(e) => change(row.workpackNumber, { reason: e.target.value })}
                      />
                    </Field>
                  )}
                </div>
                {row.retractionDeclinedReason !== undefined && <p>{`Retraction declined: ${row.retractionDeclinedReason}`}</p>}
              </section>
              <section aria-label="For information" className="block">
                <h3 className="block__title">
                  <Icon name="alert" size={18} /> For information
                </h3>
                <div className="kv-grid">
                  {fact(
                    'Progress basis',
                    week.data?.basis === 'Hours'
                      ? 'Hours · pre-filled from approved hours'
                      : 'Physical · pre-filled from the FMS completion report',
                  )}
                  {fact('Reported by production', pctText(row.reportedByProductionPct))}
                  {fact('Hours-based %', pctText(row.hoursBasedPct))}
                  {fact('FMS actual hours', hoursText(row.fmsActualHours))}
                  {fact('Approved hours', hoursText(row.approvedHours))}
                  {fact('Previous week', weekNo !== undefined ? `Week ${weekNo - 1} locked` : '')}
                </div>
              </section>
            </>
          )}
          {row && (
            <details className="approve-details">
              <summary>{`Work Pack details · ${row.workpackNumber}`}</summary>
              <WorkPackBlocks api={api} workpackNumber={row.workpackNumber} />
            </details>
          )}
        </div>
        {checks.length > 0 ? <ChecksAside checks={checks} /> : null}
      </div>
    </TaskScreenShell>
  );
}
