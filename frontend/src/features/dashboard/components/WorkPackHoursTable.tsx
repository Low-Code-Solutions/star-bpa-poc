import { useMemo } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { useAuth } from '@/context/AuthContext';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import { apiClient } from '@/services/apiClient';
import { ToolPill } from '@/components/common/ToolPill';
import { canOpenSubPage } from '@/features/navigation/navigation';
import { useDashboardWork, useDashboardWorkPackHours, useDashboardWorkPackHoursAt } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';
import { PagedList, type PagedItem } from './PagedList';

const hours = (n: number) => `${new Intl.NumberFormat('en-US').format(Math.round(n))} h`;

/**
 * The Work Pack table of the Man-hours page (BPA-136; 03-Personas-all.html, the Man-hours list): Work Pack, Project, Phases, Estimated, Earned, Actual and Difference (actual minus earned,
 * "+n h" in red, "-n h" and "0 h" in green). The rows are read from the backend (BPA-140); earned per Work Pack is the approved percentage of the estimate (ASSUMPTION).
 * BPA-148 (Ahsan, 17 Dec 2026): like the phase widget and the Leadership page, the hours are read AT the last Locked week (from the start to that week), so Actual is the approved hours to date and not
 * those of an open week that has none yet; with no Locked week the selected dates are read.
 */
export function WorkPackHoursTable() {
  const { me } = useAuth();
  const persona = personaGroup(me?.groups ?? []) ?? '';
  const range = useDashboardWorkPackHours(persona);
  const work = useDashboardWork(persona);
  const lastWeekEnding = work.data?.progress?.lastWeekEnding;
  const at = useDashboardWorkPackHoursAt(lastWeekEnding);
  const read = work.isPending ? work : lastWeekEnding ? at : range; // wait for the week, so the rows never show the selected week first
  // BPA-148 (Ahsan, 16 Dec 2026): the Project column shows the project name as the prototype does, from the Work Pack list the user already reads (the reference when no name is known)
  const names = useWorkPackList(
    useMemo(() => apiClient(), []),
    {},
  );
  const projectName = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of Array.isArray(names.data) ? names.data : []) if (w.projectName) m.set(w.projectRef, w.projectName);
    return m;
  }, [names.data]);
  const data = work.isPending ? undefined : (read.data as typeof range.data);
  const items: PagedItem[] | undefined =
    data &&
    [...(data.rows ?? [])]
      .sort((a, b) => b.workpackNumber.localeCompare(a.workpackNumber)) // newest first (Ahsan, 8 Dec 2026): a later number is a newer Work Pack
      .map((r) => {
        const diff = Math.round(r.actualHours - r.earnedHours);
        const project = projectName.get(r.projectRef) ?? r.projectRef;
        const text = `${r.workpackNumber} ${r.projectRef} ${project} ${r.phases.join(' ')}`;
        return {
          key: r.workpackNumber,
          text,
          cells: [
            r.workpackNumber,
            project,
            r.phases.join(', '),
            hours(r.estimatedHours),
            hours(r.earnedHours),
            hours(r.actualHours),
            <span key="d" className={diff > 0 ? 'diff diff--over' : 'diff diff--under'}>
              {diff > 0 ? `+${diff} h` : diff < 0 ? `-${-diff} h` : '0 h'}
            </span>,
          ],
          action: (
            <Link
              className="row-action row-action--icon"
              to={`/workpacks/${r.workpackNumber}`}
              aria-label={`Open ${r.workpackNumber}`}
              title="Open"
            >
              <Icon name="eye" size={18} strokeWidth={1.8} />
            </Link>
          ),
        };
      });
  return (
    <PagedList
      tone="hours"
      region="Work Pack hours"
      tableLabel="Man-hours"
      columns={['Work Pack', 'Project', 'Phases', 'Estimated', 'Earned', 'Actual', 'Difference']}
      searchLabel="Search Work Packs"
      query={read}
      items={items}
      tools={
        // BPA-148 (Ahsan, 17 Dec 2026): the PPC Team's two pages under Man-hours, as the prototype puts them beside the search box
        canOpenSubPage(me?.groups ?? [], 'journal') || canOpenSubPage(me?.groups ?? [], 'fms') ? (
          <>
            {canOpenSubPage(me?.groups ?? [], 'journal') ? (
              <ToolPill icon="book" label="Hour Journal" to="/man-hours/hour-journal" />
            ) : null}
            {canOpenSubPage(me?.groups ?? [], 'fms') ? (
              <ToolPill icon="file" label="FMS files" to="/man-hours/fms-files" />
            ) : null}
          </>
        ) : undefined
      }
    />
  );
}
