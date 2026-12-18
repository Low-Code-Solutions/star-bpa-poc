import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { ListTable } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { PageHeader } from '@/components/common/PageHeader';
import { QueryState } from '@/components/common/StateView';
import { ToolPill } from '@/components/common/ToolPill';
import { isoWeek } from '@/features/dashboard/reports/progress';
import { useTrail } from '@/features/navigation/TrailContext';
import { useTasks } from '@/features/tasks/hooks/useTasks';
import { useFmsHoursExports } from '@/features/timesheets/hooks/useFmsHoursExports';
import { downloadFmsHoursExport } from '@/features/timesheets/services/fmsHoursExportService';
import type { Api } from '@/services/apiClient';
import type { FmsHoursExportRow, TaskSummary } from '@/types/api';
import { USER_TASKS } from '@/utils/constants';
import { saveBlob } from '@/utils/download';

const hours = (n: number) => `${new Intl.NumberFormat('en-US').format(Math.round(n))} h`;
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The file name of the download, as the backend names it (BPA-58, ASSUMPTION there): fms-hours-<weekEnding>-<yyyy-MM>.xlsx. */
const fileName = (f: FmsHoursExportRow) => `fms-hours-${f.weekEnding}-${f.periodMonth.slice(0, 7)}.xlsx`;

/**
 * Man-hours › FMS files (BPA-148; docs/ui-prototype/03-Personas-all.html, the PPC Team's "FMS files": "Download approved hours as an FMS timesheet file · upload the weekly FMS completion report"):
 * a row per weekly file with the approved hours, the file, the hand-off to FMS and the completion report, read from the backend (GET /api/v1/fms-hours-exports). Row actions: "Record hand-off" for a file
 * not handed off yet and "Upload again" for a completion report with rows not read open the PPC Team's own task in My tasks (the task is the only place that writes, so the page never calls Camunda);
 * "Download file" always gives the stored .xlsx. "Upload completion report" opens the open upload task. A button with no open task to act on is disabled.
 */
export function FmsFilesPage({ api }: { api: Api }) {
  useTrail([
    { label: 'Man-hours', to: '/man-hours' },
    { label: 'FMS files', to: '/man-hours/fms-files' },
  ]);
  const navigate = useNavigate();
  const read = useFmsHoursExports(api);
  const tasks = useTasks(api).data ?? [];
  const [page, setPage] = useState(0);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const all = read.data ?? [];

  const taskOf = (elementId: string, weekEnding?: string): TaskSummary | undefined =>
    tasks.find((t) => t.elementId === elementId && (weekEnding === undefined || t.weekEnding === weekEnding));
  const openTask = (task: TaskSummary) => navigate('/tasks', { state: { taskKey: task.key } });
  const uploadTask = taskOf(USER_TASKS.uploadCompletionReport);

  async function download(f: FmsHoursExportRow) {
    const blob = await downloadFmsHoursExport(api, f.id);
    if (!blob) {
      setNotice('The file could not be downloaded.');
      return;
    }
    setNotice('');
    saveBlob(blob, fileName(f));
  }

  const weekLabel = (f: FmsHoursExportRow) => {
    const sameWeek = all.filter((x) => x.weekEnding === f.weekEnding).length > 1; // a week that crosses a month has a file per month (S5)
    return `Week ${isoWeek(f.weekEnding)}${sameWeek ? ` · ${MONTH.format(new Date(`${f.periodMonth}T00:00:00Z`))}` : ''}`;
  };
  const handOff = (f: FmsHoursExportRow) =>
    f.rejectedAt ? (
      <span
        key="h"
        className="fms-state fms-state--bad"
      >{`Rejected by FMS · ${f.rejectedReason ?? ''} · lines in next file`}</span>
    ) : f.sentAt ? (
      `Sent by ${f.sentBy ?? ''}`
    ) : (
      <span key="h" className="fms-state fms-state--wait">
        To record
      </span>
    );
  const report = (f: FmsHoursExportRow) => {
    const r = f.completionReport;
    if (!r) {
      return '—';
    }
    if (r.outcome === 'Invalid') {
      return (
        <span key="r" className="fms-state fms-state--bad">
          Uploaded · file not accepted
        </span>
      );
    }
    return r.rowsNotRead > 0 ? (
      <span
        key="r"
        className="fms-state fms-state--bad"
      >{`Uploaded · ${r.rowsNotRead} ${r.rowsNotRead === 1 ? 'row' : 'rows'} not read`}</span>
    ) : (
      'Uploaded · all rows read'
    );
  };
  // one icon a row, as the prototype: the eye records the hand-off, the arrow up uploads the report again, the arrow down downloads the file (also when there is no open task to act on)
  const actions = (f: FmsHoursExportRow) => {
    const pending = !f.sentAt && !f.rejectedAt ? taskOf(USER_TASKS.sendHoursToFms, f.weekEnding) : undefined;
    const again =
      f.completionReport && (f.completionReport.rowsNotRead > 0 || f.completionReport.outcome === 'Invalid')
        ? taskOf(USER_TASKS.uploadCompletionReport, f.weekEnding)
        : undefined;
    const label = pending ? 'Record hand-off' : again ? 'Upload again' : 'Download file';
    return (
      <button
        type="button"
        className="row-action row-action--icon"
        aria-label={label}
        title={`${label} · ${weekLabel(f)}`}
        onClick={() => (pending ? openTask(pending) : again ? openTask(again) : download(f))}
      >
        <Icon name={pending ? 'eye' : again ? 'upload' : 'download'} size={18} strokeWidth={1.8} />
      </button>
    );
  };
  const fileState = (f: FmsHoursExportRow) => (f.sentAt || f.rejectedAt ? 'Downloaded' : 'Created at cut-off'); // ASSUMPTION: a file PPC has handed to FMS (or FMS rejected) was downloaded; the portal does not log downloads
  const q = search.trim().toLowerCase();
  const files = all.filter(
    (f) => !q || `${weekLabel(f)} ${fileState(f)} ${f.rejectedReason ?? ''} ${f.sentBy ?? ''}`.toLowerCase().includes(q),
  );
  const at = Math.min(page, Math.max(0, Math.ceil(files.length / PAGE_SIZE) - 1));
  const shown = files.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  return (
    <>
      <PageHeader
        title="FMS files"
        subtitle="Download approved hours as an FMS timesheet file · upload the weekly FMS completion report"
        icon="file"
      />
      <section aria-label="FMS files" className="fms-files">
        <div className="paged-list__bar paged-list__bar--tools">
          <input
            type="search"
            aria-label="Search weeks"
            placeholder="Search weeks"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
          <ToolPill
            icon="upload"
            label="Upload completion report"
            onClick={() => uploadTask && openTask(uploadTask)}
            disabled={!uploadTask}
            title={uploadTask ? undefined : 'There is no open Upload FMS completion report task'}
          />
        </div>
        {notice ? <p role="alert">{notice}</p> : null}
        <QueryState query={read} isFailed={() => false} isEmpty={() => false}>
          {() => (
            <>
              <ListTable
                label="FMS files"
                empty="No FMS files yet. The first is created at the weekly cut-off."
                columns={['Week', 'Approved hours', 'FMS timesheet file', 'Hand-off', 'Completion report']}
                rows={shown.map((f) => ({
                  key: f.id,
                  cells: [
                    <strong key="w">{weekLabel(f)}</strong>,
                    f.approvedHours === undefined ? '–' : hours(f.approvedHours),
                    fileState(f),
                    handOff(f),
                    report(f),
                  ],
                  action: actions(f),
                }))}
              />
              <Pager page={at} total={files.length} onChange={setPage} />
            </>
          )}
        </QueryState>
      </section>
    </>
  );
}
