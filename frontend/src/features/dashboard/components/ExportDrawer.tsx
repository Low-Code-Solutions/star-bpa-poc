import { useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '@/services/apiClient';
import { saveBlob } from '@/utils/download';
import { useDashboardFilters } from '../DashboardFilters';
import { useDashboardProjects } from '../hooks/useDashboardReads';
import { toCsv } from '../reports/csv';
import {
  REPORTS,
  buildReport,
  exportDatesError,
  exportFileName,
  scopeLabel,
  type ReportDef,
  type ReportInput,
} from '../reports/reportDefinitions';
import { getDashboardManHours, getDashboardWork, getDashboardWorkPackHours } from '../services/dashboardService';

/**
 * "Download a report" of the Leadership header (BPA-118 checkpoint 6; docs/ui-prototype/02-Leadership-dashboard.html): the eleven reports as CSV, over the projects selected on the dashboard and the export's OWN
 * dates (they start as the dashboard's and never change them). Rows come from the same scoped dashboard reads, asked for the export's range, so no row outside the user's projects can appear (ProjectScope).
 * No PDF button (plan question 12). Esc or "Close" closes it.
 */
export function ExportDrawer({ onClose }: { onClose: () => void }) {
  const filters = useDashboardFilters();
  const projects = useDashboardProjects();
  const api = useMemo(() => apiClient(), []);
  const [from, setFrom] = useState(filters.from);
  const [to, setTo] = useState(filters.to);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => opener?.focus();
  }, []);
  const error =
    exportDatesError(from, to) ??
    (filters.projects.length === 0 ? 'Select at least one project to download a report' : undefined); // no project would read as ALL the projects
  const scope = scopeLabel(filters.projects.length, filters.allProjects.length);

  async function download(report: ReportDef) {
    if (error || busy) return;
    setBusy(true);
    setFailed(false);
    setMessage('');
    try {
      const query = { from, to, project: filters.projects };
      const needs = (shape: string) => report.shape === shape;
      const [wp, mh, work] = await Promise.all([
        needs('workpack') || needs('project') ? getDashboardWorkPackHours(api, query) : undefined,
        needs('phase') ? getDashboardManHours(api, query) : undefined,
        needs('cbs') ? getDashboardWork(api, query) : undefined,
      ]);
      const input: ReportInput = {
        projects: (projects.data?.rows ?? []).filter((p) => filters.projects.includes(p.projectRef)),
        workPacks: wp?.rows ?? [],
        phases: mh?.phases ?? [],
        cbs: work?.signals?.cbs ?? [],
      };
      const table = buildReport(report.shape, input);
      const name = exportFileName(report.name, scope, from, to);
      saveBlob(new Blob([toCsv(table.head, table.rows)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
      setMessage(`Downloaded ${name} (${table.rows.length} rows).`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Download a report"
      tabIndex={-1}
      className="data-drawer"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="data-drawer__head">
        <div>
          <span className="data-drawer__kicker">Export</span>
          <h2>Download a report</h2>
        </div>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="section-panel__sub">
        Scope: {scope}. Earned figures use locked weeks only. The dates apply to the export only.
      </p>
      <div className="export-dates">
        <label>
          From
          <input type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </label>
      </div>
      {error ? (
        <span role="alert" className="field-error">
          {error}
        </span>
      ) : null}
      {failed ? <span role="alert">We couldn&apos;t build the report. Try again.</span> : null}
      {message ? <p role="status">{message}</p> : null}
      <ul className="export-list">
        {REPORTS.map((r) => (
          <li key={r.name}>
            <span>
              {r.group} · {r.name}
            </span>
            <button
              type="button"
              className="button"
              aria-label={`Download ${r.name}`}
              disabled={Boolean(error) || busy}
              onClick={() => download(r)}
            >
              CSV
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
