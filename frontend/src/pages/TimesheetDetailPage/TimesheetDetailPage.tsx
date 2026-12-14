import { useLocation, useParams } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { PageHeader } from '@/components/common/PageHeader';
import { useDashboardTimeSheets } from '@/features/dashboard/hooks/useDashboardReads';
import { personaGroup } from '@/features/dashboard/sections';
import { useTrail } from '@/features/navigation/TrailContext';
import { ChecksAside } from '@/features/workpacks/components/ChecksAside';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import { useAuth } from '@/context/AuthContext';
import type { Api } from '@/services/apiClient';
import type { DashboardTimeSheets, WorkPackDetail } from '@/types/api';
import { showDate } from '@/utils/dates';

type Row = DashboardTimeSheets['rows'][number];
type HourLine = WorkPackDetail['hours']['lines'][number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
/** "TS-" and the first 8 characters of the line id, as the list shows it (BPA-142). */
export const shortId = (id: string) => (UUID.test(id) ? `TS-${id.slice(0, 8).toUpperCase()}` : id);
const phaseName = (phase: string) => (phase === 'Engineering' ? 'E&I' : phase);
const STEP: Record<string, string> = {
  Timekeeper: 'With Timekeeper',
  ProductionSupervisor: 'With Production Supervisor',
  Ppc: 'With PPC Team',
};
/** The list's status of a line of the Work Pack read (the Time sheets read says the same). */
const statusOf = (l: HourLine) => (l.status === 'Submitted' ? (l.step ? STEP[l.step] : 'With Timekeeper') : l.status);

/**
 * BPA-148 (Ahsan, 14 Dec 2026): the page the View icon of a time sheet opens, as the prototype draws it (breadcrumb Dashboard › Time sheets › TS-…, a head with the Work Pack, project, work date and status, the
 * "Hours" block and the "Checks" aside). It replaces the read-only dialog. The row comes from the Time sheets read (or from the list when it opened the page); the hours are the lines of the Work Pack
 * read (the same for every persona) with the row's work date and status, one line for each Worker and phase, with the Worker's name and position. ASSUMPTION: a time sheet here is the Work Pack's lines of one
 * work date at one status (the contract has no time sheet header above the lines). "No automatic checks for this step." is the prototype's text for every step.
 */
export function TimesheetDetailPage({ api }: { api: Api }) {
  const { id = '' } = useParams();
  const { me } = useAuth();
  const fromList = (useLocation().state as { row?: Row } | null)?.row;
  const read = useDashboardTimeSheets(personaGroup(me?.groups ?? []) ?? '');
  const row = fromList?.id === id ? fromList : read.data?.rows.find((r) => r.id === id);
  const workpackNumber = row?.workpackNumber ?? '';
  const workPack = useWorkPack(api, workpackNumber);
  const detail = workPack.data && 'detail' in workPack.data ? workPack.data.detail : null;
  useTrail([{ label: 'Time sheets', to: '/timesheets' }, { label: shortId(id) }]);

  const lines = (detail?.hours.lines ?? []).filter(
    (l) => row && l.workDate === row.workDate && statusOf(l) === row.status && l.status !== 'Rejected',
  );
  const people = new Map((detail?.workers ?? []).map((w) => [w.badgeNo, w]));
  const total = lines.reduce((sum, l) => sum + l.hours, 0);
  const title = row ? shortId(row.id) : shortId(id);
  const subtitle = row
    ? [row.workpackNumber, detail?.summary.projectName, showDate(row.workDate), row.status].filter(Boolean).join(' · ')
    : read.isPending
      ? ''
      : 'Time sheet not found';

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} icon="clock" />
      <div className="create-grid">
        <div className="create-grid__blocks">
          <section aria-label="Hours" className="block">
            <h3 className="block__title">
              <Icon name="clock" size={18} /> {lines.length > 0 ? `Hours · ${total} h` : 'Hours'}
            </h3>
            <table className="block-table" aria-label="Hours of the time sheet">
              <thead>
                <tr>
                  <th scope="col">Badge No.</th>
                  <th scope="col">Worker</th>
                  <th scope="col">Position</th>
                  <th scope="col">Phase</th>
                  <th scope="col">Hours</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={`${l.badgeNo}-${l.phase}-${i}`}>
                    <td>{l.badgeNo}</td>
                    <td>{people.get(l.badgeNo)?.workerName ?? '–'}</td>
                    <td>{people.get(l.badgeNo)?.role ?? '–'}</td>
                    <td>{phaseName(l.phase)}</td>
                    <td>{`${l.hours} h`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
        <ChecksAside checks={[]} empty="No automatic checks for this step." />
      </div>
    </>
  );
}
