import { useAuth } from '@/context/AuthContext';
import { useDashboardWorkPackHours } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';
import { PagedList, type PagedItem } from './PagedList';

const hours = (n: number) => `${new Intl.NumberFormat('en-US').format(Math.round(n))} h`;

/**
 * The Work Pack table of the Man-hours page (BPA-136; 03-Personas-all.html, the Man-hours list): Work Pack, Project, Phases, Estimated, Earned, Actual and Difference (actual minus earned,
 * "+n h" in red, "-n h" in green). No endpoint gives man-hours per Work Pack (C20), so the rows are WireMock demo data, sized to add up to the demo sections above.
 */
export function WorkPackHoursTable() {
  const { me } = useAuth();
  const read = useDashboardWorkPackHours(personaGroup(me?.groups ?? []) ?? '');
  const items: PagedItem[] | undefined = read.data?.rows.map((r) => {
    const diff = Math.round(r.actualHours - r.earnedHours);
    const text = `${r.workpackNumber} ${r.projectRef} ${r.phases.join(' ')}`;
    return {
      key: r.workpackNumber,
      text,
      cells: [
        <strong key="n">{r.workpackNumber}</strong>,
        r.projectRef,
        r.phases.join(', '),
        hours(r.estimatedHours),
        hours(r.earnedHours),
        hours(r.actualHours),
        <span key="d" className={diff > 0 ? 'diff diff--over' : diff < 0 ? 'diff diff--under' : 'diff'}>
          {diff > 0 ? `+${diff} h` : diff < 0 ? `-${-diff} h` : '0 h'}
        </span>,
      ],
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
    />
  );
}
