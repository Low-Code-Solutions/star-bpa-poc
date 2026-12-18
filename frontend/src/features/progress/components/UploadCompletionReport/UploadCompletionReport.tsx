import { useRef, useState } from 'react';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { TaskScreenShell } from '@/features/tasks/components/TaskScreenShell';
import type { Task, TaskScreenProps } from '@/features/tasks/tasks.types';
import type { CompletionReportResult } from '@/types/api';
import { showDate } from '@/utils/dates';
import { uploadCompletionReport } from '../../services/completionReportService';

/** What to tell the user when an upload is refused: the backend's own text for a 400 or a 413, a plain reason for 403 and 404, else a general one. */
function refusal(status: number, detail?: string): string {
  if ((status === 400 || status === 413) && detail) {
    return detail;
  }
  if (status === 403) {
    return 'You are not allowed to upload the completion report';
  }
  if (status === 404) {
    return 'This task is no longer open';
  }
  return 'The file could not be uploaded';
}

type UploadCard = {
  key: number;
  name: string;
  size: number;
  state: 'ready' | 'uploading' | 'done';
  result?: CompletionReportResult;
};

/** "60 kB", "1.2 MB": the size line of a file card (BPA-148, 18 Dec 2026). */
function sizeText(bytes: number): string {
  return bytes < 1000
    ? `${bytes} B`
    : bytes < 1_000_000
      ? `${Math.round(bytes / 1000)} kB`
      : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

const STATE_TEXT = { ready: 'Ready to upload', uploading: 'Uploading…', done: 'Completed' } as const;

/**
 * BPA-59: the Upload FMS completion report screen on the shared TaskScreenShell (UserTask_UploadCompletionReport, group ppc-team). PPC uploads the weekly
 * report (.xlsx or .csv) into this task, so it belongs to the task's week; the result is every row, as written, with its outcome, or one file-level line
 * (the BPA-52 pattern). Several uploads may be made: the latest one is what Complete task sends (completionReportId, bpa.tasks write allow-list).
 * The checks here are the contract's 400 "File is required" and "Completion report is required" (an ASSUMPTION text); every other text comes from the
 * backend, which also returns the task here with "No usable rows in the completion report" when the report had no usable row.
 */
export function UploadCompletionReport({ api, taskKey, onDone }: TaskScreenProps) {
  const [weekEnding, setWeekEnding] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CompletionReportResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [cards, setCards] = useState<UploadCard[]>([]);
  const nextKey = useRef(1);

  /** A chosen or dropped file is the one card waiting to be uploaded; it replaces an earlier waiting card. */
  function choose(picked: File | null) {
    setFile(picked);
    setProblem(null);
    setCards((all) => [
      ...all.filter((c) => c.state !== 'ready'),
      ...(picked ? [{ key: nextKey.current++, name: picked.name, size: picked.size, state: 'ready' as const }] : []),
    ]);
  }

  /** The cross of a card: a waiting card clears the chosen file; an uploaded one is taken back, and the result falls back to the one before it, if any. */
  function remove(card: UploadCard) {
    const rest = cards.filter((c) => c.key !== card.key);
    setCards(rest);
    if (card.state === 'ready') {
      setFile(null);
      if (input.current) input.current.value = '';
    } else if (card.result && card.result.id === result?.id) {
      setResult([...rest].reverse().find((c) => c.result)?.result ?? null);
    }
  }

  function loaded(task: Task) {
    const v = (task.variables ?? {}) as Record<string, unknown>;
    setWeekEnding(typeof v.weekEnding === 'string' ? v.weekEnding : '');
  }

  async function upload() {
    if (!file) {
      setProblem('File is required');
      return;
    }
    setProblem(null);
    setBusy(true);
    const mark = (state: UploadCard['state'], done?: CompletionReportResult) =>
      setCards((all) => all.map((c) => (c.state === 'ready' || c.state === 'uploading' ? { ...c, state, result: done } : c)));
    mark('uploading');
    try {
      const uploaded = await uploadCompletionReport(api, file, taskKey);
      if (uploaded.ok) {
        setResult(uploaded.result);
        mark('done', uploaded.result);
        setFile(null);
        if (input.current) input.current.value = '';
      } else {
        mark('ready');
        setProblem(refusal(uploaded.status, uploaded.detail));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <TaskScreenShell
      api={api}
      taskKey={taskKey}
      title="Upload FMS completion report"
      onDone={onDone}
      onLoaded={loaded}
      check={() => (result ? [] : ['Completion report is required'])}
      variables={() => ({ completionReportId: result?.id })}
      actions={
        <>
          <Button disabled={busy} onClick={() => void upload()}>
            Upload report
          </Button>
          <Button type="submit" className="button--primary">
            Complete task
          </Button>
        </>
      }
    >
      {weekEnding !== '' && <p>{`Week ending ${showDate(weekEnding)}`}</p>}
      <section aria-label="Completion report upload" className="assignment-file">
        <div
          className={`dropzone${dragging ? ' dropzone--over' : ''}${file ? ' dropzone--filled' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            choose(e.dataTransfer.files?.[0] ?? null);
          }}
        >
          <span className="dropzone__icon" aria-hidden="true">
            <Icon name="upload" size={22} strokeWidth={1.8} />
          </span>
          <p className="dropzone__text">Drag and drop the completion report here, or</p>
          <input
            ref={input}
            id="completion-report-file"
            className="visually-hidden"
            type="file"
            accept=".xlsx,.csv"
            aria-label="Completion report file"
            onChange={(e) => choose(e.target.files?.[0] ?? null)}
          />
          <Button className="dropzone__choose" onClick={() => input.current?.click()}>
            Choose file
          </Button>
          <p className="dropzone__hint">.xlsx or .csv</p>
        </div>
        {cards.length > 0 && (
          <ul className="file-cards" aria-label="Chosen files">
            {cards.map((c) => (
              <li key={c.key} className={`file-card file-card--${c.state}`}>
                <div className="file-card__head">
                  <span className="file-card__name">{c.name}</span>
                  <button
                    type="button"
                    className="file-card__remove"
                    aria-label={`Remove ${c.name}`}
                    title="Remove"
                    onClick={() => remove(c)}
                  >
                    <Icon name="close" size={14} strokeWidth={2.2} />
                  </button>
                </div>
                <div className="file-card__meta">
                  <span>{sizeText(c.size)}</span>
                  <span className="file-card__state">{STATE_TEXT[c.state]}</span>
                </div>
                {c.state !== 'ready' ? <div className={`file-card__bar file-card__bar--${c.state}`} aria-hidden="true" /> : null}
              </li>
            ))}
          </ul>
        )}
        {problem && (
          <p role="alert" className="notice notice--error">
            {problem}
          </p>
        )}
        {result &&
          (result.outcome ? (
            <p className="notice">{result.outcome}</p>
          ) : (
            <table className="sign-table">
              <caption>{`Result of ${result.fileName}`}</caption>
              <thead>
                <tr>
                  <th scope="col">Row</th>
                  <th scope="col">Workpack number</th>
                  <th scope="col">Completion %</th>
                  <th scope="col">Actual hours</th>
                  <th scope="col">Source</th>
                  <th scope="col">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row, i) => (
                  <tr key={`${row.rowNumber}-${i}`}>
                    <td>{row.rowNumber}</td>
                    <td>{row.workpackNumber ?? ''}</td>
                    <td>{row.completionPct ?? ''}</td>
                    <td>{row.actualHours ?? ''}</td>
                    <td>{row.source ?? ''}</td>
                    <td>{row.outcome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
      </section>
    </TaskScreenShell>
  );
}
