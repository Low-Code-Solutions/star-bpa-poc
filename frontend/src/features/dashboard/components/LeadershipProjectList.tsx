import { useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { Link } from 'react-router';
import { SegmentedTabs } from '@/components/common/SegmentedTabs';
import { ListTable } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { SectionPanel } from '@/components/common/SectionPanel';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardProjects } from '../hooks/useDashboardReads';
import { LeadershipTimeline } from './LeadershipTimeline';

/**
 * The Leadership Project list (BPA-131 scenario 1 opens a project "from the Project list"; docs/ui-prototype/02-Leadership-dashboard.html, the Project list): Project, Stage, Health,
 * Facility Type, CRPO No., Work Packs, Estimated, Earned %, Δ vs plan (h) and Actual, with a "View" that opens the project page. The persona Projects page reads master data, which the
 * backend refuses for leadership (BPA-122), so for the leadership persona this list takes its place. BPA-118 checkpoint 2 (decision of the Build Lead, 7 Dec 2026): the list is the backend's own read of the user's projects (BPA-143), no longer WireMock.
 * ASSUMPTION: not in any story (plan BPA-131 Q1); the health text is the stub's.
 */
export function LeadershipProjectList() {
  const read = useDashboardProjects();
  const [view, setView] = useState<'Project list' | 'Timeline'>('Project list');
  const [page, setPage] = useState(0);
  const total = read.data?.rows.length ?? 0;
  const at = Math.min(page, Math.max(0, Math.ceil(total / PAGE_SIZE) - 1));
  return (
    <SectionPanel id="project-list" title="Project list" icon="folder">
      <SegmentedTabs label="Project view" options={['Project list', 'Timeline'] as const} value={view} onChange={setView} />
      {view === 'Timeline' ? <LeadershipTimeline /> : null}
      <QueryStatus query={read} cards={1} />
      {view === 'Project list' && read.data ? (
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
          rows={read.data.rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE).map((p) => ({
            key: p.projectRef,
            cells: [
              <strong key="n">{p.name}</strong>,
              p.stage,
              p.health,
              p.facilityType ?? '-',
              p.crpoNo ?? '-',
              p.workpacks ?? '-',
              p.estimatedHours !== undefined ? `${p.estimatedHours} h` : '-',
              p.earnedPct !== undefined ? `${p.earnedPct}%` : '-',
              p.deltaHours !== undefined ? `${p.deltaHours > 0 ? '+' : ''}${p.deltaHours}` : '-',
              p.actualHours !== undefined ? `${p.actualHours} h` : '-',
            ],
            action: (
              <Link
                className="row-action row-action--icon"
                title="View"
                to={`/projects/${p.projectRef}`}
                aria-label={`View ${p.projectRef}`}
              >
                <Icon name="eye" size={18} strokeWidth={1.8} />
              </Link>
            ),
          }))}
          empty="No projects"
        />
      ) : null}
      {view === 'Project list' && read.data ? <Pager page={at} total={total} onChange={setPage} /> : null}
    </SectionPanel>
  );
}
