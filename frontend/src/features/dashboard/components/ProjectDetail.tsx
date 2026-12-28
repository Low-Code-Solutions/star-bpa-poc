import { useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { Link } from 'react-router';
import { KpiTile } from '@/components/common/KpiTile';
import { ListTable } from '@/components/common/ListTable';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionPanel } from '@/components/common/SectionPanel';
import { EmptyState, QueryStatus } from '@/components/common/StateView';
import { useSectionMenu, useScrollSpy, type MenuSection } from '@/features/navigation/SectionMenu';
import { useTrail } from '@/features/navigation/TrailContext';
import { useDashboardProject } from '../hooks/useDashboardReads';
import { DataDrawer } from './DataDrawer';
import { ProjectSection } from './ProjectSection';
import { PALETTE } from '@/styles/palette';

const NO_LIVE_DATA = 'No POC activity · only In Progress projects have live data';

/** The side menu items, in the template's order and with its labels (02-Leadership-dashboard.html: Overview, Facilities, ... History); ids as the template's `pd-<label>`. */
const MENU: MenuSection[] = [
  { id: 'pd-top', label: 'Overview' },
  { id: 'pd-facilities', label: 'Facilities' },
  { id: 'pd-activities', label: 'Activities' },
  { id: 'pd-work-packs', label: 'Work Packs' },
  { id: 'pd-production-time-sheet', label: 'Production Time Sheet' },
  { id: 'pd-manpower', label: 'Manpower' },
  { id: 'pd-materials-drawings', label: 'Materials & Drawings' },
  { id: 'pd-weekly-progress', label: 'Weekly Progress' },
  { id: 'pd-cost-control', label: 'Cost Control' },
  { id: 'pd-history', label: 'History' },
];
const OVERVIEW_ONLY = MENU.slice(0, 1);

const h = (n: number) => `${n} h`;
const signed = (n: number) => `${n > 0 ? '+' : ''}${n} h`;

/**
 * A project on one page (BPA-131, U-D92; docs/ui-prototype/02-Leadership-dashboard.html, the project detail, whose tabs the story replaces by one page and a side menu): the header,
 * four totals and nine sections, each with eight rows a page. The page is the backend's own read (BPA-143, built by BPA-118 checkpoint 2; decision of the Build Lead, 7 Dec 2026), no longer WireMock. A detail ignores the dates, the projects and the filters (U-D92): no filter control is drawn and the read takes the project reference only.
 * A project that is not live shows its stage, Facility Type and CRPO No. and "No POC activity ...", with no totals and no section (ASSUMPTION: the template's totals would be empty).
 * ASSUMPTIONS: the health text is the stub's (no rule, no source); no Yard Supervisor (no source).
 */
export function ProjectDetail({ projectRef }: { projectRef: string }) {
  const read = useDashboardProject(projectRef);
  const project = read.data ?? undefined;
  const [crewOf, setCrewOf] = useState<string | null>(null); // BPA-118 checkpoint 7: the Work Pack whose crew is open
  useTrail([{ label: 'Projects', to: '/projects' }, { label: project?.name ?? projectRef }]);
  const live = Boolean(project?.live);
  // BPA-118 checkpoint 2: the nine sections are built in checkpoint 7; until then a live project has identity and totals only, and no empty table is drawn
  const sections = live && project?.facilities !== undefined;
  useSectionMenu(project ? (sections ? MENU : OVERVIEW_ONLY) : null);
  useScrollSpy(
    MENU.map((m) => m.id),
    sections,
  );

  const t = project?.totals;
  return (
    <>
      <div id="pd-top">
        <PageHeader
          title={project?.name ?? projectRef}
          subtitle={
            project
              ? [project.stage, project.facilityType, project.crpoNo, project.health].filter(Boolean).join(' · ')
              : undefined
          }
          icon="folder"
        />
        <QueryStatus query={read} cards={1} />
        {read.data === null ? (
          <EmptyState title="Project not found" text="No project with this reference is in the list." />
        ) : null}
        {project && live && t ? (
          <div className="kpi-grid">
            <KpiTile label="Estimated" dot={PALETTE.blueMid} value={h(t.estimatedHours)} sub={`${t.workpacks} Work Packs`} />
            <KpiTile label="Earned" dot="#2E9A5E" value={h(t.earnedHours)} sub={`${t.earnedPct}% · Week ${t.week}`} />
            <KpiTile
              label="Δ vs plan"
              dot={t.deltaHours < 0 ? '#D64545' : '#2E9A5E'}
              value={signed(t.deltaHours)}
              sub={`Plan ${h(t.planHours)}`}
              tone={t.deltaHours < 0 ? 'bad' : 'good'}
            />
            <KpiTile label="Actual" dot={PALETTE.primary} value={h(t.actualHours)} sub={`PPC-approved to Week ${t.actualWeek}`} />
          </div>
        ) : null}
      </div>
      {project && !live ? (
        <SectionPanel id="pd-no-live-data" title={NO_LIVE_DATA} icon="folder">
          <ListTable
            label="Stage, Facility Type and CRPO No."
            columns={['Item', 'Value']}
            rows={[
              { key: 'stage', cells: ['Stage', project.stage] },
              { key: 'ftype', cells: ['Facility Type', project.facilityType ?? '-'] },
              { key: 'crpo', cells: ['CRPO No.', project.crpoNo ?? '-'] },
            ]}
            empty="No rows"
          />
        </SectionPanel>
      ) : null}
      {project && sections ? (
        <div className="dashboard-sections project-detail">
          <ProjectSection
            id="pd-facilities"
            title="Facilities"
            icon="folder"
            columns={['Facility', 'Name', 'Activities', 'Work Packs', 'Estimated', 'Earned %']}
            rows={(project.facilities ?? []).map((f) => ({
              key: f.facility,
              cells: [f.facility, f.name, f.activities, f.workpacks, h(f.estimatedHours), `${f.earnedPct}%`],
            }))}
          />
          <ProjectSection
            id="pd-activities"
            title="Activities"
            icon="chart"
            columns={[
              'Activity',
              'Discipline',
              'Facility',
              'WBS',
              'CBS',
              'Work Packs',
              'Estimated',
              'Earned %',
              'Plan %',
              'Δ (h)',
            ]}
            rows={(project.activities ?? []).map((a) => ({
              key: a.activity,
              cells: [
                a.activity,
                a.discipline,
                a.facility,
                a.wbs,
                a.cbs,
                a.workpacks,
                h(a.estimatedHours),
                `${a.earnedPct}%`,
                `${a.planPct}%`,
                a.deltaHours,
              ],
            }))}
          />
          <ProjectSection
            id="pd-work-packs"
            title="Work Packs"
            icon="wp"
            columns={['Work Pack', 'Activity', 'Status', 'Estimated', 'Earned', 'Actual', 'Workers', 'Date to complete']}
            rows={[...(project.workpacks ?? [])]
              .sort((a, b) => b.workpackNumber.localeCompare(a.workpackNumber))
              .map((w) => ({
                key: w.workpackNumber,
                cells: [
                  w.workpackNumber,
                  w.activity,
                  w.status,
                  h(w.estimatedHours),
                  h(w.earnedHours),
                  h(w.actualHours),
                  w.crew && w.crew.length > 0 ? (
                    <button
                      type="button"
                      className="link-button"
                      aria-label={`Crew of ${w.workpackNumber}`}
                      onClick={() => setCrewOf(w.workpackNumber)}
                    >
                      {w.workers}
                    </button>
                  ) : (
                    w.workers
                  ),
                  w.dateToComplete,
                ],
              }))}
          />
          <ProjectSection
            id="pd-production-time-sheet"
            title="Hours by week and status"
            icon="clock"
            columns={[
              'Week',
              'Draft',
              'With Timekeeper',
              'With Production Supervisor',
              'With PPC Team',
              'Returned',
              'Approved',
              'Total',
            ]}
            rows={[...(project.hoursByWeek ?? [])].reverse().map((r) => ({
              key: r.week,
              cells: [
                r.week,
                h(r.draft),
                h(r.withTimekeeper),
                h(r.withProductionSupervisor),
                h(r.withPpcTeam),
                h(r.returned),
                h(r.approved),
                h(r.draft + r.withTimekeeper + r.withProductionSupervisor + r.withPpcTeam + r.returned + r.approved),
              ],
            }))}
          />
          <ProjectSection
            id="pd-manpower"
            title="Workers"
            icon="user"
            columns={[
              'Badge No.',
              'Name',
              'Position',
              'Employee Type',
              'Department',
              'Yard Supervisor',
              'Project',
              'Work Pack · phase',
              'Hours in period',
            ]}
            rows={(project.workers ?? []).map((w) => ({
              key: w.badgeNo,
              cells: [
                w.badgeNo,
                w.name,
                w.position,
                w.employeeType,
                w.department,
                w.yardSupervisor,
                project.projectRef,
                w.workpackPhase,
                h(w.hours),
              ],
              action: (
                <Link
                  className="row-action row-action--icon"
                  title="View"
                  to={`/manpower/${w.badgeNo}`}
                  state={{
                    from: [
                      { label: 'Projects', to: '/projects' },
                      { label: project.name, to: `/projects/${project.projectRef}` },
                    ],
                  }}
                  aria-label={`View Worker ${w.badgeNo}`}
                >
                  <Icon name="eye" size={18} strokeWidth={1.8} />
                </Link>
              ),
            }))}
          />
          <ProjectSection
            id="pd-materials-drawings"
            title="Materials and drawings"
            icon="wp"
            columns={['Work Pack', 'Status', 'Materials', 'Traceability No.', 'Drawing', 'Drawing status', 'Revision notice']}
            rows={(project.materials ?? []).map((m) => ({
              key: m.workpackNumber,
              cells: [m.workpackNumber, m.status, m.materials, m.traceabilityNo, m.drawing, m.drawingStatus, m.revisionNotice],
            }))}
          />
          <ProjectSection
            id="pd-weekly-progress"
            title="Weekly progress"
            icon="chart"
            columns={['Week', 'Cut-off', 'Earned %', 'Plan %', 'Earned (cumulative)', 'Actual in week', 'Status']}
            rows={[...(project.weeklyProgress ?? [])].reverse().map((w) => ({
              key: w.week,
              cells: [w.week, w.cutOff, `${w.earnedPct}%`, `${w.planPct}%`, h(w.earnedCumulative), h(w.actualInWeek), w.status],
            }))}
          />
          <ProjectSection
            id="pd-cost-control"
            title="CBS man-hours"
            icon="chart"
            columns={['CBS', 'Activity', 'Budget Hours', 'Earned', 'Actual', 'Forecast', 'Variance']}
            rows={(project.cbs ?? []).map((c) => ({
              key: c.cbs,
              cells: [
                c.cbs,
                c.activity,
                h(c.budgetHours),
                h(c.earnedHours),
                h(c.actualHours),
                h(c.forecastHours),
                signed(c.varianceHours),
              ],
            }))}
          />
          <ProjectSection
            id="pd-history"
            title="History"
            icon="clock"
            columns={['Week', 'Event']}
            rows={[...(project.history ?? [])].reverse().map((e, i) => ({ key: `${e.week}-${i}`, cells: [e.week, e.event] }))}
          />
        </div>
      ) : null}
      {crewOf && project ? (
        <DataDrawer
          kicker="Work Pack"
          data={{
            title: `Crew of ${crewOf}`,
            rule: 'The Workers assigned to this Work Pack, with their estimated hours.',
            head: ['Badge No', 'Name', 'Position', 'Estimated h'],
            rows:
              (project.workpacks ?? [])
                .find((w) => w.workpackNumber === crewOf)
                ?.crew?.map((c) => [c.badgeNo, c.name, c.position, String(c.estimatedHours)]) ?? [],
          }}
          onClose={() => setCrewOf(null)}
        />
      ) : null}
    </>
  );
}
