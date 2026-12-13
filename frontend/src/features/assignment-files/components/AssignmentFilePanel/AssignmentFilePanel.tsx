import { useState } from 'react';
import { Toast } from '@/components/common/Toast';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import type { Api } from '@/services/apiClient';
import type { AssignmentFileResult } from '@/types/api';
import { handOffMessage } from '@/utils/handOff';
import { AssignmentFileUpload } from '../AssignmentFileUpload';

/** A row of the file the validation accepted ("Assigned", BPA-22); "Pending" is not decided yet; every other text is a rejection (BPA-12, BPA-22). */
const ACCEPTED = 'Assigned';
const PENDING = 'Pending';

/** The hand-off of a file whose rows are all decided: one sentence per Work Pack that got Workers, then who acts next. None while a row is Pending or when no row was accepted. */
export function handOffOf(result: AssignmentFileResult | null): string | null {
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

/** The Checks of an upload: the file, the rows valid and the rows rejected (BPA-146). */
export function assignmentChecks(result: AssignmentFileResult | null): CheckItem[] {
  const rows = result?.rows ?? [];
  const valid = rows.filter((r) => r.outcome === ACCEPTED).length;
  const rejected = rows.filter((r) => r.outcome !== ACCEPTED && r.outcome !== PENDING).length;
  const plural = (n: number) => (n === 1 ? 'row' : 'rows');
  return [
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
}

/**
 * The assignment file form of the Production Team, in the "Assignment file" tab of the Work Pack detail (BPA-146, decision of Ahsan, 3 Dec 2026: one place, no separate page): the upload of BPA-12
 * (template, file, row validation, result, CSV) with the prototype's Checks (rows valid, rows rejected and what that means) and the hand-off to the Supervisor. The file names its Work Packs, so the
 * Work Pack on show is context only; the backend validates each row and keeps all or none of a Work Pack's rows (BPA-12, BPA-13, C-E). The backend's group rule is the real check (ADR 0004).
 */
export function AssignmentFilePanel({ api, groups }: { api: Api; groups: string[] }) {
  const [result, setResult] = useState<AssignmentFileResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const checks = assignmentChecks(result);
  return (
    <>
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <div className="create-grid">
        <div className="create-grid__blocks">
          <AssignmentFileUpload
            api={api}
            groups={groups}
            onResult={(next) => {
              setResult(next);
              setNotice(handOffOf(next));
            }}
          />
        </div>
        <ChecksAside checks={checks} />
      </div>
    </>
  );
}
