import type { ReactNode } from 'react';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { useActivities } from '@/features/reference-data';
import type { Api } from '@/services/apiClient';
import { ChecksAside, type CheckItem } from '@/features/workpacks/components/ChecksAside';
import { stageOf } from '@/features/workpacks/components/WorkPackDetail/stage';
import { useReleaseContext } from '@/features/workpacks/hooks/useReleaseContext';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import type { HoursSubmission, HoursSubmissionLine } from '@/types/api';
import { DAILY_HOURS_LIMIT } from '@/utils/constants';
import { showDate } from '@/utils/dates';

/**
 * BPA-148 (Ahsan, 14 Dec 2026): the body the prototype draws for every hours decision screen (Validate hours of the Timekeeper, Approve hours of the Production Supervisor and the PPC Team):
 * the Hours block (Badge No., Worker, Position, Phase, Hours), the read-only Work Pack, Project and activity, Drawing revisions and Materials blocks, and the Checks aside. The screen
 * adds what is its own: the Checks it wants first ("Next round" is the Timekeeper's), the Amend column and panel, and the Reason box ({@code children}, shown after the blocks).
 */
const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);
const fact = (label: string, value: string) => (
  <div key={label}>
    <span>{label}</span>
    <strong>{value || '–'}</strong>
  </div>
);
const shown = (iso?: string) => (iso ? showDate(iso) : '');

/** The header line ("Round N · WP · work date · waiting X h") and the numbers the Checks use. */
export function useHoursReview(api: Api, workpackNumber: string, submission: HoursSubmission | null | undefined) {
  const workPack = useWorkPack(api, workpackNumber);
  const detail = workPack.data && 'detail' in workPack.data ? workPack.data.detail : null;
  const lines = submission?.lines ?? [];
  const workDate = lines.map((l) => l.workDate).sort()[lines.length - 1];
  const waiting = submission ? Math.max(0, Math.floor((Date.now() - Date.parse(submission.submittedAt)) / 3_600_000)) : 0;
  const subtitle = [`Round ${submission?.roundNo ?? '–'}`, workpackNumber, shown(workDate), `waiting ${waiting} h`]
    .filter(Boolean)
    .join(' · ');
  return { detail, lines, waiting, subtitle };
}

/** The read-only blocks every hours and progress screen shows (BPA-148): Work Pack, Project and activity, Drawing revisions, Materials and reservations. */
export function WorkPackBlocks({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const workPack = useWorkPack(api, workpackNumber);
  const detail = workPack.data && 'detail' in workPack.data ? workPack.data.detail : null;
  const context = useReleaseContext(api, workpackNumber).data ?? null;
  const activities = useActivities(api);
  const summary = detail?.summary;
  const activity = activities.find((x) => x.activityRef === summary?.activityRef);
  const reservedOf = (materialRef: string) => context?.reservations.find((r) => r.materialRef === materialRef);
  return (
    <>
      <section aria-label="Work Pack details" className="block">
        <h3 className="block__title">
          <Icon name="wp" size={18} /> Work Pack
        </h3>
        <div className="kv-grid">
          {fact('Work Pack', workpackNumber)}
          {fact('Status', summary?.status ?? '')}
          {fact('Stage', summary ? stageOf(summary, !!detail?.overview.print) : '')}
          {fact('Estimate', summary?.estimatedHours !== undefined ? `${summary.estimatedHours} h` : '')}
          {fact('Department', summary?.departmentRef ?? '')}
          {fact('Date to complete', shown(detail?.overview.completionDate))}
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
          {fact('Discipline', activity?.discipline ?? summary?.discipline ?? '')}
          {fact('CBS', context?.cbsCode ?? '')}
          {fact(
            'Baseline',
            activity?.baselineStart && activity.baselineEnd
              ? `${showDate(activity.baselineStart)} – ${showDate(activity.baselineEnd)}`
              : '',
          )}
          {fact('Budgeted units', activity?.budgetedUnits !== undefined ? String(activity.budgetedUnits) : '')}
        </div>
      </section>
      <section className="block">
        <h3 className="block__title">
          <Icon name="folder" size={18} /> Drawing revisions · read only from D365 Document Control
        </h3>
        <table className="block-table" aria-label="Drawing revisions">
          <thead>
            <tr>
              <th scope="col">Revision</th>
              <th scope="col">Status</th>
              <th scope="col">Registered</th>
              <th scope="col">Counts for release</th>
            </tr>
          </thead>
          <tbody>
            {(context?.revisions ?? []).map((r, i) => (
              <tr key={r.revision}>
                <td>{`${context?.drawingRef} Rev ${r.revision}${i === 0 ? ' (latest)' : ''}`}</td>
                <td>{r.status}</td>
                <td>{showDate(r.registeredAt)}</td>
                <td>{r.countsForRelease ? 'Yes · approved' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="block">
        <h3 className="block__title">
          <Icon name="cube" size={18} /> Materials and reservations · read only from D365 F&amp;O
        </h3>
        <table className="block-table" aria-label="Materials">
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Phase</th>
              <th scope="col">Reserved for drawing</th>
              <th scope="col">Traceability No.</th>
            </tr>
          </thead>
          <tbody>
            {(detail?.overview.materials ?? []).map((m, i) => {
              const reservation = reservedOf(m.materialRef);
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
    </>
  );
}

export function HoursReview({
  api,
  workpackNumber,
  review,
  nextRound = false,
  deciderCheck = false,
  onAmend,
  amend,
  children,
}: {
  api: Api;
  workpackNumber: string;
  review: ReturnType<typeof useHoursReview>;
  /** the Timekeeper's "Next round" check */
  nextRound?: boolean;
  /** the PPC Team's "Decider not an earlier decider" check (the backend refuses a user who decided these hours at an earlier step) */
  deciderCheck?: boolean;
  /** with it each line has an Amend button (the Timekeeper after "Amend hours") */
  onAmend?: (line: HoursSubmissionLine) => void;
  /** the Timekeeper's amend panel, after the Hours block */
  amend?: ReactNode;
  children?: ReactNode;
}) {
  const { detail, lines, waiting } = review;
  const people = new Map((detail?.workers ?? []).map((w) => [w.badgeNo, w]));
  const total = lines.reduce((sum, l) => sum + l.hours, 0);
  const perDay = new Map<string, number>();
  lines.forEach((l) => perDay.set(`${l.badgeNo}|${l.workDate}`, (perDay.get(`${l.badgeNo}|${l.workDate}`) ?? 0) + l.hours));
  const over = [...perDay.entries()]
    .filter(([, h]) => h > DAILY_HOURS_LIMIT)
    .map(([k]) => people.get(k.split('|')[0])?.workerName ?? k.split('|')[0]);
  const checks: CheckItem[] = [
    ...(nextRound
      ? [{ label: 'Next round', state: 'pass', detail: 'Lines booked after sending wait for the next round' } as CheckItem]
      : []),
    ...(deciderCheck
      ? [{ label: 'Decider not an earlier decider', state: 'pass', detail: 'Checked when you decide' } as CheckItem]
      : []),
    { label: 'Within phase budget', state: 'pass', detail: 'Checked at booking' },
    {
      label: 'Daily limit',
      state: over.length === 0 ? 'pass' : 'fail',
      detail: over.length === 0 ? `No Worker over ${DAILY_HOURS_LIMIT} h` : `${over.join(', ')} over ${DAILY_HOURS_LIMIT} h`,
    },
    { label: 'Waiting time', state: 'pass', detail: `${waiting} h` },
  ];

  return (
    <div className="create-grid">
      <div className="create-grid__blocks">
        <section aria-label="Hours sent" className="block">
          <h3 className="block__title">
            <Icon name="clock" size={18} /> {`Hours · ${total} h`}
          </h3>
          <table className="block-table" aria-label="Hours sent table">
            <thead>
              <tr>
                <th scope="col">Badge No.</th>
                <th scope="col">Worker</th>
                <th scope="col">Position</th>
                <th scope="col">Phase</th>
                <th scope="col">Hours</th>
                {onAmend && <th scope="col">Amend</th>}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td>{l.badgeNo}</td>
                  <td>{people.get(l.badgeNo)?.workerName ?? '–'}</td>
                  <td>{people.get(l.badgeNo)?.role ?? '–'}</td>
                  <td>{phaseName(l.phase)}</td>
                  <td>{`${l.hours} h`}</td>
                  {onAmend && (
                    <td>
                      <Button aria-label={`Amend ${l.badgeNo} ${showDate(l.workDate)} ${l.phase}`} onClick={() => onAmend(l)}>
                        Amend
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {amend}
        <WorkPackBlocks api={api} workpackNumber={workpackNumber} />
        {children}
      </div>
      <ChecksAside checks={checks} />
    </div>
  );
}
