import { Link } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import { useDashboardWorkers } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';
import { PagedList, type PagedItem } from './PagedList';

/**
 * The Workers table of the Manpower page (BPA-136; 03-Personas-all.html, the Manpower list): Badge No., Worker, Position, Type, Work Packs, Hours and Leave. Workers are myPeople data and no
 * read exists (C20), so the rows are WireMock demo data. "Work Packs" shows the number of Work Packs, never their list (the read carries only the count). The Badge No. (employee_ref, D59) is the
 * row's key and first cell, and its "View" action opens the Worker detail (BPA-133, `/manpower/<badgeNo>`). Type and Leave rest on ASSUMPTIONS C11 and worker_leave.
 */
export function WorkersTable() {
  const { me } = useAuth();
  const read = useDashboardWorkers(personaGroup(me?.groups ?? []) ?? '');
  const items: PagedItem[] | undefined = read.data?.rows.map((w) => ({
    key: w.badgeNo,
    action: (
      <Link className="row-action" to={`/manpower/${w.badgeNo}`} aria-label={`View Worker ${w.badgeNo}`}>
        View
      </Link>
    ),
    text: `${w.badgeNo} ${w.name} ${w.position} ${w.employeeType}`,
    cells: [
      w.badgeNo,
      <strong key="n">{w.name}</strong>,
      w.position,
      w.employeeType,
      `${w.workpackCount} ${w.workpackCount === 1 ? 'Work Pack' : 'Work Packs'}`,
      `${w.hours} h`,
      w.onLeave ? (
        <span key="l" className="leave">
          On leave
        </span>
      ) : (
        '-'
      ),
    ],
  }));
  return (
    <PagedList
      tone="workers"
      region="Workers"
      tableLabel="Manpower"
      columns={['Badge No.', 'Worker', 'Position', 'Type', 'Work Packs', 'Hours', 'Leave']}
      searchLabel="Search Workers"
      query={read}
      items={items}
      demo={false}
    />
  );
}
