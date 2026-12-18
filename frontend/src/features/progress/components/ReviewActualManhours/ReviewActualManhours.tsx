import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '@/components/common/Icon';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import { showDate } from '@/utils/dates';
import { reviewMessages } from '../../reviewMessages';
import { getCbsActuals } from '../../services/progressService';

/**
 * BPA-64: the Review actual man-hours screen on the shared TaskScreenShell (UserTask_ReviewActualManhours, group cost-controller). One row per CBS of the week: the
 * actual man-hours (approved hours, POC), the Current Forecast, the ETC (forecast minus actual; a negative ETC is highlighted and raises no extra alert), the variance %,
 * the result of the check and whether an alert was raised, and a remark per CBS, required where an alert was raised (FRD-22 §22.5.6.5). The lines with no CBS (D40) are
 * shown as one "No CBS" row with their hours and no remark. Complete task sends cbsReviews, one entry for every CBS row (bpa.tasks write allow-list). The checks use the
 * backend's texts, which it checks again. BPA-65: the read-only cost columns (cost, Revised Budget, cost variance %, cost result, all SAR) sit after the man-hour result and a cost alert needs a remark too.
 */
const num = (value?: number) => (value === undefined ? '–' : value.toLocaleString('en-US', { maximumFractionDigits: 2 }));
const hours = (value?: number) => (value === undefined ? '–' : `${num(value)} h`);
const signed = (value?: number) => (value === undefined ? '–' : `${value > 0 ? '+' : ''}${num(value)}%`);
const two = (value?: number) => (value === undefined ? '' : value.toFixed(2));

/**
 * BPA-148 (Ahsan, 18 Dec 2026): drawn as the prototype's Cost Controller screen: the page head (icon, "Review actual man-hours by CBS", the week), an "Actual man-hours by CBS" card (CBS, Current forecast,
 * Approved actual, ETC, Over %, Alert, Remark) with a negative ETC in red, ten rows a page, the Checks aside and the buttons Complete review and
 * Cancel. The cost figures of BPA-65 (read only) are kept in a "Cost check" card under the man-hours, since the prototype has none. ASSUMPTION: the "Alerts sent" detail ("Cost Controller and PCON Manager") is the prototype's text.
 * The data, the checks and the variable (cbsReviews) are as BPA-64 and BPA-65 built them.
 */
export function ReviewActualManhours({ api, taskKey, onDone, onClose }: TaskScreenProps) {
  const [weekEnding, setWeekEnding] = useState('');
  const [notice, setNotice] = useState('');
  const [remarks, setRemarks] = useState<Record<string, string>>({}); // by CBS code (the unique id of the row): kept while the user pages, and every CBS of every page goes into cbsReviews
  const [pageMh, setPageMh] = useState(0);
  const [pageCost, setPageCost] = useState(0);
  const week = useQuery({
    queryKey: ['cbs-actuals', weekEnding],
    queryFn: () => getCbsActuals(api, weekEnding),
    enabled: weekEnding !== '',
  });
  const rows = week.data?.cbs ?? [];
  const remarkOf = (cbs: string, stored?: string) => remarks[cbs] ?? stored ?? '';
  const alerted = (row: (typeof rows)[number]) => row.alert || row.costAlert;
  const lastPage = (n: number) => Math.max(0, Math.ceil(n / PAGE_SIZE) - 1);
  const withCost = rows.filter((r) => r.actualCost !== undefined || r.revisedBudgetCost !== undefined);
  const missing = rows.filter((r) => alerted(r) && remarkOf(r.cbsCodeRef, r.remark).trim() === '').length;
  const negative = rows.filter((r) => r.etc !== undefined && r.etc < 0).length;
  const checks: CheckItem[] = [
    {
      label: 'Alerts sent',
      state: 'pass',
      detail: rows.some(alerted) ? 'Cost Controller and PCON Manager' : 'No alert was raised this week',
    },
    {
      label: 'Remarks',
      state: missing > 0 ? 'fail' : 'pass',
      detail: missing > 0 ? `${missing} alerted CBS without a remark` : 'Every alerted CBS has a remark',
    },
    {
      label: 'ETC',
      state: negative > 0 ? 'warn' : 'pass',
      detail: negative > 0 ? `${negative} CBS with negative ETC` : 'No CBS with negative ETC',
    },
  ];

  /** The remark field of a CBS row: the same remark in both tables, kept under the CBS code. */
  const remarkField = (row: (typeof rows)[number], label: string) => (
    <input
      type="text"
      id={`${label === 'Remark' ? 'remark' : 'cost-remark'}-${row.cbsCodeRef}`}
      name={`remark-${row.cbsCodeRef}`}
      aria-label={`${label} for ${row.cbsCodeRef}`}
      className="review-table__remark"
      value={remarkOf(row.cbsCodeRef, row.remark)}
      placeholder={alerted(row) ? 'Required' : 'Optional'}
      onChange={(e) => setRemarks((all) => ({ ...all, [row.cbsCodeRef]: e.target.value }))}
    />
  );

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWeekEnding(typeof v.weekEnding === 'string' ? v.weekEnding : '');
    // BPA-66: why the Project Manager sent the week back to this screen (read allow-list weekDecision, weekChangeTarget, weekDecisionReason)
    const reason = typeof v.weekDecisionReason === 'string' ? v.weekDecisionReason : '';
    setNotice(
      v.weekDecision === 'ChangesRequested' && v.weekChangeTarget === 'CostReview' && reason !== ''
        ? `Week sent back: ${reason}`
        : '',
    );
  }

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Review actual man-hours by CBS"
      icon="chart"
      subtitle={weekEnding !== '' ? `Week ending ${showDate(weekEnding)}` : undefined}
      onDone={onDone}
      onLoaded={loaded}
      completeLabel="Complete review"
      onCancel={onClose}
      check={() =>
        week.isError || (week.isFetched && !week.data) ? ['The week could not be loaded'] : reviewMessages(rows, remarks)
      }
      variables={() => ({
        cbsReviews: rows.map((row) => ({ cbsCodeRef: row.cbsCodeRef, remark: remarkOf(row.cbsCodeRef, row.remark).trim() })),
      })}
    >
      {notice !== '' && <p className="notice notice--return">{notice}</p>}
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Actual man-hours by CBS" className="block">
            <h3 className="block__title">
              <Icon name="clock" size={18} /> Actual man-hours by CBS
            </h3>
            <div className="review-scroll">
              <table className="block-table review-table">
                <thead>
                  <tr>
                    <th scope="col">CBS</th>
                    <th scope="col">Current forecast</th>
                    <th scope="col">Approved actual</th>
                    <th scope="col">ETC</th>
                    <th scope="col">Over</th>
                    <th scope="col">Alert</th>
                    <th scope="col">Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .slice(
                      Math.min(pageMh, lastPage(rows.length)) * PAGE_SIZE,
                      (Math.min(pageMh, lastPage(rows.length)) + 1) * PAGE_SIZE,
                    )
                    .map((row) => (
                      <tr key={row.cbsCodeRef}>
                        <td>{row.cbsCodeRef}</td>
                        <td>{hours(row.currentForecastManhours)}</td>
                        <td>{hours(row.actualManhours)}</td>
                        <td className={row.etc !== undefined && row.etc < 0 ? 'sign-table__cell--negative' : undefined}>
                          {hours(row.etc)}
                        </td>
                        <td className={row.alert ? 'review-table__over' : undefined}>{signed(row.variancePct)}</td>
                        <td className={alerted(row) ? 'review-table__over' : undefined}>
                          {row.alert ? 'Man-hour alert' : row.costAlert ? 'Cost alert' : '—'}
                        </td>
                        <td>{remarkField(row, 'Remark')}</td>
                      </tr>
                    ))}
                  {week.data && Math.min(pageMh, lastPage(rows.length)) === lastPage(rows.length) && (
                    <tr>
                      <td>No CBS</td>
                      <td>–</td>
                      <td>{hours(week.data.noCbsManhours)}</td>
                      <td>–</td>
                      <td>–</td>
                      <td>—</td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pager page={Math.min(pageMh, lastPage(rows.length))} total={rows.length} onChange={setPageMh} />
          </section>
          {withCost.length > 0 && (
            <section aria-label="Cost check" className="block">
              <h3 className="block__title">
                <Icon name="chart" size={18} /> Cost check (SAR)
              </h3>
              <div className="review-scroll">
                <table className="block-table review-table">
                  <thead>
                    <tr>
                      <th scope="col">CBS</th>
                      <th scope="col">Cost SAR</th>
                      <th scope="col">Revised Budget SAR</th>
                      <th scope="col">Cost variance %</th>
                      <th scope="col">Cost result</th>
                      <th scope="col">Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {withCost
                      .slice(
                        Math.min(pageCost, lastPage(withCost.length)) * PAGE_SIZE,
                        (Math.min(pageCost, lastPage(withCost.length)) + 1) * PAGE_SIZE,
                      )
                      .map((row) => (
                        <tr key={row.cbsCodeRef}>
                          <td>{row.cbsCodeRef}</td>
                          <td>{two(row.actualCost)}</td>
                          <td>{two(row.revisedBudgetCost)}</td>
                          <td>{two(row.costVariancePct)}</td>
                          <td className={row.costAlert ? 'review-table__over' : undefined}>{row.costResult}</td>
                          <td>{remarkField(row, 'Cost remark')}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <Pager page={Math.min(pageCost, lastPage(withCost.length))} total={withCost.length} onChange={setPageCost} />
            </section>
          )}
        </div>
        <ChecksAside checks={checks} />
      </div>
    </TaskScreenShell>
  );
}
