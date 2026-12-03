import { Link } from 'react-router';
import { ListTable } from '@/components/common/ListTable';
import { SectionPanel } from '@/components/common/SectionPanel';
import { QueryStatus } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { useDashboardProjects } from '../hooks/useDashboardReads';
import { personaGroup } from '../sections';

/**
 * The Leadership Project list (BPA-131 scenario 1 opens a project "from the Project list"; docs/ui-prototype/02-Leadership-dashboard.html, the Project list): Project, Stage, Health,
 * Facility Type, CRPO No., Work Packs, Estimated, Earned %, Δ vs plan (h) and Actual, with a "View" that opens the project page. The persona Projects page reads master data, which the
 * backend refuses for leadership (BPA-122), so for the leadership persona this list takes its place. No endpoint reads the projects and none is built (decision of Ahsan, 3 Dec 2026): the project figures are synthetic WireMock data, with no chip.
 * ASSUMPTION: not in any story (plan BPA-131 Q1); the health text is the stub's.
 */
export function LeadershipProjectList() {
  const { me } = useAuth();
  const read = useDashboardProjects(personaGroup(me?.groups ?? []) ?? me?.groups[0] ?? '');
  return (
    <SectionPanel id="project-list" title="Project list" icon="folder">
      <QueryStatus query={read} cards={1} />
      {read.data ? (
        <ListTable
          label="Project list"
          columns={[
            'Project',
            'Stage',
            'Health',
            'Facility Type',
            'CRPO No.',
            'Work Packs',
            'Estimated',
            'Earned %',
            'Δ vs plan (h)',
            'Actual',
          ]}
          rows={read.data.rows.map((p) => ({
            key: p.projectRef,
            cells: [
              <strong key="n">{p.name}</strong>,
              p.stage,
              p.health,
              p.facilityType,
              p.crpoNo,
              p.live ? p.workpacks : '-',
              p.live ? `${p.estimatedHours} h` : '-',
              p.live ? `${p.earnedPct}%` : '-',
              p.live ? `${p.deltaHours > 0 ? '+' : ''}${p.deltaHours}` : '-',
              p.live ? `${p.actualHours} h` : '-',
            ],
            action: (
              <Link className="row-action" to={`/projects/${p.projectRef}`} aria-label={`View ${p.projectRef}`}>
                View
              </Link>
            ),
          }))}
          empty="No projects"
        />
      ) : null}
    </SectionPanel>
  );
}
