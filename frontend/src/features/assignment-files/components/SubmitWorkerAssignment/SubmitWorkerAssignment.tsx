import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { Toast } from '@/components/common/Toast';
import { useActivities } from '@/features/reference-data';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { useReleaseContext } from '@/features/workpacks/hooks/useReleaseContext';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import type { Api } from '@/services/apiClient';
import type { AssignmentFileResult } from '@/types/api';
import { showDate } from '@/utils/dates';
import { saveBlob } from '@/utils/download';
import {
  downloadAssignmentFileResultCsv,
  downloadAssignmentTemplate,
  getAssignmentFileResult,
  uploadAssignmentFile,
} from '../../services/assignmentFileService';
import { assignmentChecks, handOffOf } from '../AssignmentFilePanel';

const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);

/** What to tell the user when an upload is refused (as the Assignment file tab). */
function refusal(status: number, detail?: string): string {
  if (status === 400 && detail) return detail;
  if (status === 403) return 'You are not allowed to upload an assignment file';
  if (status === 413) return 'The file is too large (at most 5 MB)';
  return 'The file could not be uploaded';
}

/**
 * BPA-148 (Ahsan, 13 Dec 2026): the "Submit Worker assignment" page the Production Team opens from My tasks and the bell, as docs/ui-prototype/10-Persona-Production-pt.html draws it: the Work Pack, its
 * project and activity, drawing revisions and material reservations read only, then the Assignment file (drop zone and "Choose file"), the Checks on the side and the buttons "Submit valid rows" and
 * "Cancel". It uses the upload of BPA-12 unchanged (POST /api/v1/assignment-files; the file names its Work Packs, so this Work Pack is context; the backend validates every row). The Assignment file tab of
 * the Work Pack detail stays as it was.
 */
export function SubmitWorkerAssignment({
  api,
  workpackNumber,
  onCancel,
}: {
  api: Api;
  workpackNumber: string;
  onCancel: () => void;
}) {
  const detail = useWorkPack(api, workpackNumber).data;
  const context = useReleaseContext(api, workpackNumber).data ?? null;
  const activities = useActivities(api);
  const summary = detail && 'detail' in detail ? detail.detail.summary : undefined;
  const overview = detail && 'detail' in detail ? detail.detail.overview : undefined;
  const activity = activities.find((a) => a.activityRef === summary?.activityRef);

  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<AssignmentFileResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  async function submit() {
    if (!file) {
      setProblem('File is required');
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const uploaded = await uploadAssignmentFile(api, file);
      if (uploaded.ok) {
        setResult(uploaded.result);
        setNotice(handOffOf(uploaded.result));
      } else {
        setProblem(refusal(uploaded.status, uploaded.detail));
      }
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!result) return;
    setProblem(null);
    const latest = await getAssignmentFileResult(api, result.id);
    if (latest) {
      setResult(latest);
      setNotice(handOffOf(latest));
    } else {
      setProblem('The result could not be loaded');
    }
  }

  async function downloadResult() {
    if (!result) return;
    setProblem(null);
    const csv = await downloadAssignmentFileResultCsv(api, result.id);
    if (csv) saveBlob(csv, `${result.fileName.replace(/\.xlsx$/i, '')}-result.csv`);
    else setProblem('The result could not be downloaded');
  }

  async function downloadTemplate() {
    setProblem(null);
    const template = await downloadAssignmentTemplate(api);
    if (template) saveBlob(template, 'worker-assignment-template.xlsx');
    else setProblem('The template could not be downloaded');
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      setFile(dropped);
      setProblem(null);
    }
  }

  const checks: CheckItem[] = assignmentChecks(result);
  const fact = (label: string, value: string) => (
    <div key={label}>
      <span>{label}</span>
      <strong>{value || '–'}</strong>
    </div>
  );
  const stage =
    summary?.status === 'In Progress'
      ? 'In Progress · waiting for assignment file'
      : 'Released · scheduled and printed · waiting for assignment file';

  return (
    <section aria-label="Submit Worker assignment" className="task-sheet">
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Work Pack details" className="block">
            <h3 className="block__title">
              <Icon name="wp" size={18} /> Work Pack
            </h3>
            <div className="kv-grid">
              {fact('Work Pack', workpackNumber)}
              {fact('Status', summary?.status ?? '')}
              {fact('Stage', summary ? stage : '')}
              {fact('Estimate', summary?.estimatedHours === undefined ? '' : `${summary.estimatedHours} h`)}
              {fact('Department', summary?.departmentRef ?? '')}
              {fact('Date to complete', overview?.completionDate ? showDate(overview.completionDate) : '')}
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
                <Icon name="folder" size={18} /> Drawing revisions · read only from D365 Document Control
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
                      <td colSpan={4}>{`${context.drawingRef} has no revision`}</td>
                    </tr>
                  ) : (
                    context.revisions.map((r, i) => (
                      <tr key={r.revision}>
                        <td>{`${context.drawingRef} Rev ${r.revision}${i === 0 ? ' (latest)' : ''}`}</td>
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
                <Icon name="cube" size={18} /> Materials and reservations · read only from D365 F&amp;O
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
          <section className="block" aria-label="Assignment file upload">
            <h3 className="block__title">
              <Icon name="upload" size={18} /> Assignment file
            </h3>
            <div
              className={`dropzone${over ? ' dropzone--over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={drop}
            >
              <p className="dropzone__text">{file ? file.name : 'Drop the Excel assignment file here'}</p>
              <input
                ref={picker}
                type="file"
                accept=".xlsx"
                aria-label="Assignment file"
                className="visually-hidden"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setProblem(null);
                }}
              />
              <Button onClick={() => picker.current?.click()}>Choose file</Button>
              <button type="button" className="dropzone__link" onClick={() => void downloadTemplate()}>
                Standard assignment template · .xlsx only
              </button>
            </div>
            {problem ? (
              <p role="alert" className="notice notice--error">
                {problem}
              </p>
            ) : null}
          </section>
          {result ? (
            <section className="block" aria-label="Row validation">
              <h3 className="block__title">
                <Icon name="wp" size={18} /> Row validation
              </h3>
              {result.outcome ? (
                <p className="notice">{result.outcome}</p>
              ) : (
                <table className="block-table" aria-label={`Result of ${result.fileName}`}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Badge No.</th>
                      <th>Name</th>
                      <th>Result</th>
                      <th>Message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, i) => {
                      const valid = row.outcome === 'Assigned';
                      const pending = row.outcome === 'Pending';
                      return (
                        <tr key={`${row.rowNumber ?? 'x'}-${i}`} className={valid || pending ? undefined : 'row--invalid'}>
                          <td>{row.rowNumber ?? ''}</td>
                          <td>{row.badgeNo ?? ''}</td>
                          <td>{row.workerName || '—'}</td>
                          <td className={valid || pending ? undefined : 'row__result--invalid'}>
                            {valid ? 'Valid' : pending ? 'Pending' : 'Invalid'}
                          </td>
                          <td>
                            {valid || pending
                              ? ''
                              : row.wpOutcome
                                ? `${row.outcome ?? ''} (${row.wpOutcome})`
                                : (row.outcome ?? '')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              <div className="task-sheet__actions">
                <Button onClick={() => void refresh()}>Refresh result</Button>
                <Button onClick={() => void downloadResult()}>Download result (CSV)</Button>
              </div>
            </section>
          ) : null}
          <div className="task-sheet__actions">
            <Button className="button--primary" disabled={busy || !file || result !== null} onClick={() => void submit()}>
              Submit valid rows
            </Button>
            <Button onClick={onCancel}>Cancel</Button>
          </div>
        </div>
        <ChecksAside checks={checks} />
      </div>
    </section>
  );
}
