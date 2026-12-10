import { useEffect, useRef } from 'react';
import type { DashboardTimeSheets } from '@/types/api';
import { showDate } from '@/utils/dates';

export type TimeSheetRow = DashboardTimeSheets['rows'][number];

/**
 * The "View" of a time sheet line on the Time sheets page: a read-only dialog with the fields of the row the read returned (no new read). Esc or "Close" closes it and focus returns to the View button.
 * Waiting hours and Returned times are shown only when the row has them (BPA-118, ASSUMPTION).
 */
export function TimeSheetViewDialog({ row, shortId, onClose }: { row: TimeSheetRow; shortId: string; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => opener?.focus();
  }, []);
  const facts: [string, string][] = [
    ['Time sheet', shortId],
    ['Work Pack', row.workpackNumber],
    ['Yard Supervisor', row.yardSupervisor ?? '–'],
    ['Phase', row.phase],
    ['Work date', showDate(row.workDate)],
    ['Hours', `${row.hours} h`],
    ['Status', row.status],
    ...(row.waitingHours !== undefined ? ([['Waiting', `${row.waitingHours} h`]] as [string, string][]) : []),
    ...(row.returnedTimes !== undefined ? ([['Returned', `${row.returnedTimes} time(s)`]] as [string, string][]) : []),
  ];
  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={`Time sheet ${shortId}`}
      tabIndex={-1}
      className="data-drawer"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="data-drawer__head">
        <div>
          <span className="data-drawer__kicker">Time sheet</span>
          <h2>{shortId}</h2>
        </div>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
      </div>
      <dl className="worker-facts">
        {facts.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
