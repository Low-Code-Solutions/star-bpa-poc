import { useState } from 'react';
import { Link } from 'react-router';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { PageHeader } from '@/components/common/PageHeader';
import { QueryStatus } from '@/components/common/StateView';
import { Toast } from '@/components/common/Toast';
import { useAuth } from '@/context/AuthContext';
import { AssignmentFileUpload } from '@/features/assignment-files';
import { useTrail, useTrailBack } from '@/features/navigation/TrailContext';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import type { AssignmentFileResult, WorkPackListRow } from '@/types/api';
import { showDate } from '@/utils/dates';
import { handOffMessage } from '@/utils/handOff';

const EMPTY = '–';
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';
/** A row of the file the validation accepted ("Assigned", BPA-22); "Pending" is not decided yet; every other text is a rejection (BPA-12, BPA-22). */
const ACCEPTED = 'Assigned';
const PENDING = 'Pending';

/** What the Assignment column says for a Work Pack's assignment state ("AwaitingFile" and no state are "Not submitted", the prototype's text). */
function assignmentText(state?: string | null): string {
  return state === 'Assigned' || state === 'Assigning' || state === 'Replacing' ? state : 'Not submitted';
}

/** The hand-off of a file whose rows are all decided: one sentence per Work Pack that got Workers, then who acts next. None while a row is Pending or when no row was accepted. */
function handOffOf(result: AssignmentFileResult | null): string | null {
  if (!result || result.rows.length === 0 || result.rows.some((r) => r.outcome === PENDING)) {
    return null;
  }
  const accepted = new Map<string, number>();
  for (const r of result.rows) {
    if (r.outcome === ACCEPTED) {
      const key = r.workpackNumber ?? 'Work Pack';
      accepted.set(key, (accepted.get(key) ?? 0) + 1);
    }
  }
  if (accepted.size === 0) {
    return null;
  }
  const parts = [...accepted].map(
    ([wp, n]) => `${wp}: ${n} ${n === 1 ? 'Worker' : 'Workers'} assigned; Digital Time sheets ready.`,
  );
  return handOffMessage(parts.join(' '), 'supervisor');
}

/**
 * Work Packs › Assignments (BPA-146; the prototype's "Assignments" page of the Production Team, the tool "Worker assignments" of the Work Packs page). The scheduled Work Packs (Released or In
 * Progress, with a planned start) with their assignment, a search and a pager of ten; a Work Pack without a file offers "Submit file", which opens the form "Submit Worker assignment": the
 * assignment file upload of BPA-12 (template, upload, row validation, result) with the prototype's Checks (rows valid, rows rejected and what that means) and the hand-off to the Supervisor. The file
 * itself names its Work Packs, so the Work Pack on show is context only; the backend validates each row and keeps all or none of a Work Pack's rows (BPA-12, BPA-13, C-E). Not built, no endpoint:
 * "File history" (the list of uploads) and "Replace file" (starting a replacement); proposed as new Stories. The backend's group rule is the real check (ADR 0004).
 */
export function AssignmentsPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const list = useWorkPackList(api, {});
  const [open, setOpen] = useState<WorkPackListRow | null>(null);
  const [result, setResult] = useState<AssignmentFileResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    { label: 'Assignments', to: '/workpacks/assignments' },
  ]);
  useTrailBack(open ? () => setOpen(null) : null);

  if (open) {
    const rows = result?.rows ?? [];
    const valid = rows.filter((r) => r.outcome === ACCEPTED).length;
    const rejected = rows.filter((r) => r.outcome !== ACCEPTED && r.outcome !== PENDING).length;
    const plural = (n: number) => (n === 1 ? 'row' : 'rows');
    const checks: CheckItem[] = [
      {
        label: result ? result.fileName : 'No file yet',
        state: result ? 'pass' : 'fail',
        detail: result ? `Received ${rows.length} ${plural(rows.length)}` : 'Upload the Excel file',
      },
      {
        label: `${valid} ${plural(valid)} valid`,
        state: valid > 0 ? 'pass' : 'fail',
        detail: 'Work Pack moves to Assigning, then Assigned',
      },
      {
        label: `${rejected} ${plural(rejected)} rejected`,
        state: rejected === 0 ? 'pass' : 'fail',
        detail: rejected === 0 ? 'No rejected rows' : 'They get no Journal Line or time sheet; fix them and resend',
      },
    ];
    return (
      <>
        <PageHeader
          title="Submit Worker assignment"
          subtitle={`${open.workpackNumber} · ${open.projectRef} · start ${showDate(open.plannedStartDate ?? undefined)}`}
          icon="upload"
        />
        <Toast message={notice} onDismiss={() => setNotice(null)} />
        <div className="create-grid">
          <div className="create-grid__blocks">
            <AssignmentFileUpload
              api={api}
              groups={me?.groups ?? []}
              onResult={(next) => {
                setResult(next);
                setNotice(handOffOf(next));
              }}
            />
          </div>
          <ChecksAside checks={checks} />
        </div>
        <div className="task-sheet__actions">
          <Button
            onClick={() => {
              setOpen(null);
              setResult(null);
            }}
          >
            Cancel
          </Button>
        </div>
      </>
    );
  }

  const scheduled = (list.data ?? []).filter(
    (w) => (w.status === 'Released' || w.status === 'In Progress') && w.plannedStartDate,
  );
  const q = search.trim().toLowerCase();
  const textOf = (w: WorkPackListRow) =>
    [w.workpackNumber, w.projectRef, showDate(w.plannedStartDate ?? undefined), assignmentText(w.assignmentState)]
      .join(' ')
      .toLowerCase();
  const matching = q ? scheduled.filter((w) => textOf(w).includes(q)) : scheduled;
  const at = Math.min(page, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1));
  const rows: ListRow[] = matching.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((w) => {
    const text = assignmentText(w.assignmentState);
    return {
      key: w.workpackNumber,
      cells: [
        w.workpackNumber,
        w.projectRef,
        w.plannedStartDate ? showDate(w.plannedStartDate) : EMPTY,
        text === 'Not submitted' ? (
          <span key="a" className="list-table__warn">
            {text}
          </span>
        ) : (
          text
        ),
      ],
      action:
        text === 'Not submitted' ? (
          <button
            type="button"
            className="row-action row-action--icon"
            aria-label={`Submit file ${w.workpackNumber}`}
            title="Submit file"
            onClick={() => setOpen(w)}
          >
            <Icon name="upload" size={18} strokeWidth={1.8} />
          </button>
        ) : (
          <Link
            className="row-action row-action--icon"
            to={`/workpacks/${w.workpackNumber}`}
            aria-label={`View ${w.workpackNumber}`}
            title="View"
          >
            <Icon name="eye" size={18} strokeWidth={1.8} />
          </Link>
        ),
    };
  });

  return (
    <>
      <PageHeader title="Assignments" subtitle="Submit a Worker assignment file" icon="upload" />
      <Breadcrumb />
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <QueryStatus query={list} isFailed={(d) => d === null} />
      {list.data && !list.isError ? (
        <>
          <div className="list-tools">
            <input
              type="search"
              className="list-tools__search"
              aria-label="Search Work Packs"
              placeholder="Search Work Packs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <ListTable label="Assignments" columns={['Work Pack', 'Project', 'Start', 'Assignment']} rows={rows} empty={NOTHING} />
          <Pager page={at} total={matching.length} onChange={setPage} />
        </>
      ) : null}
    </>
  );
}
