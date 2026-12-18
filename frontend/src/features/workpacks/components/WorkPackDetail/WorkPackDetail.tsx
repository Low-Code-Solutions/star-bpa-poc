import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { WorkPackChat } from '@/features/chat/components/WorkPackChat';
import { AssignmentFilePanel } from '@/features/assignment-files/components/AssignmentFilePanel';
import { canOpenModule, isLeadership } from '@/features/navigation/navigation';
import { useTrail } from '@/features/navigation/TrailContext';
import { useAuth } from '@/context/AuthContext';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { QueryStatus } from '@/components/common/StateView';
import type { Api } from '@/services/apiClient';
import { showDate } from '@/utils/dates';
import { useWorkPack } from '../../hooks/useWorkPack';
import { PRINT_GROUPS } from '@/utils/constants';
import { LifecycleBar } from '../LifecycleBar';
import { OpenTasksPanel } from '../OpenTasksPanel';
import { WorkPackPrintTab } from '../WorkPackPrintTab';
import { EMPTY, HistoryTab, HoursSummary, HoursSummaryPanel, HoursTab, OverviewTab, ProgressTab, WorkersTab, two } from './tabs';
import { assignmentWord, stageOf } from './stage';
import { InProgressSections } from './InProgressSections';

const BASE_TABS = ['Overview', 'Workers', 'Hours', 'Progress', 'History'] as const;
type Tab = (typeof BASE_TABS)[number] | 'Print' | 'Assignment file' | 'Chat';
const ASSIGNMENT_GROUP = 'production-team';

/**
 * BPA-73: the Work Pack as one case view, read only. A summary panel and the lifecycle bar, five tabs (Overview, Workers, Hours, Progress, History; BPA-146: and Print for the groups that may read a print and Assignment file for the Production Team) and a side
 * panel of the open tasks from every group. Nothing here changes the Work Pack: the actions stay on each group's task screens. An unknown number says
 * "Work Pack not found". Since BPA-79 a Work Pack of a project the user does not have is refused by the backend (403): the page shows its text and nothing else.
 */
/** One fact of the summary card (BPA-146): the label small and grey above its value; `wide` takes the whole row (the Stage). */
function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? 'detail-fact detail-fact--wide' : 'detail-fact'}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A Work Pack waits for its assignment file when it is Released or In Progress, scheduled (a planned start) and has no assignment state or "AwaitingFile" (BPA-12, BPA-13). */
function waitsForFile(summary: { status: string; plannedStartDate?: string | null; assignmentState?: string | null }): boolean {
  return (
    (summary.status === 'Released' || summary.status === 'In Progress') &&
    !!summary.plannedStartDate &&
    (summary.assignmentState == null || summary.assignmentState === 'AwaitingFile')
  );
}

export function WorkPackDetail({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const { me } = useAuth();
  const groups = me?.groups ?? [];
  // BPA-146: the print of the Work Pack and, for the Production Team, its assignment file are tabs of its detail (the backend's 403 is the real check)
  const tabs: Tab[] = [
    ...BASE_TABS,
    ...(groups.some((g) => PRINT_GROUPS.includes(g)) ? (['Print'] as const) : []),
    ...(groups.includes(ASSIGNMENT_GROUP) ? (['Assignment file'] as const) : []),
    // BPA-147: the chat of the Work Pack, for every user but a leadership-only one (the backend's 403 is the real check)
    ...(isLeadership(groups) ? [] : (['Chat'] as const)),
  ];
  const routeState = useLocation().state as { from?: string; tab?: string } | null;
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t === routeState?.tab) ?? 'Overview'); // My tasks opens the detail on a tab (BPA-146)
  // "View print" and "Upload assignment file" open their tab and scroll it into view (BPA-146); a tab opened by hand does not scroll
  const panel = useRef<HTMLDivElement>(null);
  const [scrollTo, setScrollTo] = useState<Tab | null>(null);
  useEffect(() => {
    if (scrollTo && tab === scrollTo && panel.current) {
      panel.current.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      setScrollTo(null);
    }
  }, [scrollTo, tab]);
  const query = useWorkPack(api, workpackNumber);
  const data = query.isError ? undefined : query.data; // BPA-137: never the old Work Pack under an error
  // BPA-148 (Ahsan, 17 Dec 2026): a Work Pack In Progress also shows the prototype's page (InProgressSections) between the lifecycle bar and the tabs; the summary and the tabs of BPA-73 stay
  const inProgress = !!data && 'detail' in data && data.detail.summary.status === 'In Progress';
  const open = (t: Tab) => {
    setTab(t);
    setScrollTo(t);
  };
  // BPA-126: Dashboard › Work Packs › WP-… (from the list) or Dashboard › Work Packs › Schedule › WP-… (from the Schedule page, carried in the router state)
  const from = routeState?.from;
  useTrail([
    // BPA-145: a persona whose menu hides Work Packs may open this detail (tasks, chat, the bell) but not the list, so its first crumb is plain text and has no back link
    canOpenModule(groups, 'wps') ? { label: 'Work Packs', to: '/workpacks' } : { label: 'Work Packs' },
    ...(from === 'schedule' ? [{ label: 'Schedule', to: '/workpacks/schedule' }] : []),
    { label: workpackNumber },
  ]);

  return (
    <section aria-label={`Work Pack ${workpackNumber}`} className="work-pack-detail">
      <PageHeader
        title={`Work Pack ${workpackNumber}`}
        subtitle={data && 'detail' in data ? `${data.detail.summary.projectRef} · ${data.detail.summary.status}` : undefined}
        icon="wp"
        actions={
          <>
            {/* BPA-146: the print is one click from the top of the detail, whatever tab is open (shown when the Work Pack has a print and the user may read it) */}
            {data && 'detail' in data && data.detail.overview.print && tabs.includes('Print') ? (
              <Button className="button--primary" onClick={() => open('Print')}>
                View print
              </Button>
            ) : null}
            {/* the Production Team's upload, one click from the top: a scheduled Work Pack that has no assignment file yet */}
            {data && 'detail' in data && waitsForFile(data.detail.summary) && tabs.includes('Assignment file') ? (
              <Button className="button--primary" onClick={() => open('Assignment file')}>
                Upload assignment file
              </Button>
            ) : null}
          </>
        }
      />
      <QueryStatus query={query} isFailed={(d) => d === null} />
      {data && 'notFound' in data ? <p>Work Pack not found</p> : null}
      {data && 'forbidden' in data ? <ErrorMessage text={data.forbidden} /> : null}
      {data && 'detail' in data ? (
        <div className="work-pack-detail__body">
          <div className="work-pack-detail__main">
            <section aria-label="Work Pack summary" className="detail-card">
              <dl className="detail-facts">
                <Fact label="Stage" wide>
                  {stageOf(data.detail.summary, !!data.detail.overview.print)}
                </Fact>
                <Fact label="Status">{data.detail.summary.status}</Fact>
                <Fact label="Assignment">{assignmentWord(data.detail.summary.assignmentState)}</Fact>
                <Fact label="Project">{data.detail.summary.projectRef}</Fact>
                <Fact label="Activity">{data.detail.summary.activityRef}</Fact>
                <Fact label="Drawing">{data.detail.summary.drawingRef}</Fact>
                <Fact label="Department">{data.detail.summary.departmentRef}</Fact>
                <Fact label="Date to complete">
                  {data.detail.overview.completionDate ? showDate(data.detail.overview.completionDate) : EMPTY}
                </Fact>
                <Fact label="Planned">
                  {data.detail.summary.plannedStartDate
                    ? `${showDate(data.detail.summary.plannedStartDate)} to ${showDate(data.detail.summary.plannedEndDate ?? undefined)}`
                    : EMPTY}
                </Fact>
                <Fact label="Approved %">{two(data.detail.summary.approvedPct)}</Fact>
                <Fact label="Earned MH (activity)">{two(data.detail.summary.earnedManhours)}</Fact>
              </dl>
            </section>
            <HoursSummary detail={data.detail} />
            <LifecycleBar status={data.detail.summary.status} />
            {inProgress ? <InProgressSections api={api} workpackNumber={workpackNumber} detail={data.detail} /> : null}
            <div className="detail-card detail-card--tabs">
              <div role="tablist" aria-label="Work Pack sections" className="tabs">
                {tabs.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    id={`tab-${t.replace(/ /g, '-')}`}
                    aria-selected={tab === t}
                    aria-controls={tab === t ? `panel-${t.replace(/ /g, '-')}` : undefined}
                    onClick={() => setTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div
                ref={panel}
                role="tabpanel"
                id={`panel-${tab.replace(/ /g, '-')}`}
                aria-labelledby={`tab-${tab.replace(/ /g, '-')}`}
              >
                {tab === 'Overview' ? <OverviewTab detail={data.detail} /> : null}
                {tab === 'Workers' ? <WorkersTab detail={data.detail} /> : null}
                {tab === 'Hours' ? <HoursTab detail={data.detail} /> : null}
                {tab === 'Progress' ? (
                  <ProgressTab
                    detail={data.detail}
                    api={api}
                    workpackNumber={workpackNumber}
                    canReopen={(me?.groups ?? []).includes('project-manager')}
                  />
                ) : null}
                {tab === 'History' ? <HistoryTab api={api} workpackNumber={workpackNumber} /> : null}
                {tab === 'Print' ? <WorkPackPrintTab api={api} workpackNumber={workpackNumber} /> : null}
                {tab === 'Chat' ? <WorkPackChat api={api} workpackNumber={workpackNumber} /> : null}
                {tab === 'Assignment file' ? <AssignmentFilePanel api={api} groups={groups} /> : null}
              </div>
            </div>
          </div>
          <div className="work-pack-detail__side">
            <OpenTasksPanel api={api} workpackNumber={workpackNumber} />
            <HoursSummaryPanel detail={data.detail} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
