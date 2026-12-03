import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Breadcrumb } from '@/components/common/Breadcrumb';
import { Button } from '@/components/common/Button';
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
import { EMPTY, HistoryTab, HoursTab, OverviewTab, ProgressTab, WorkersTab, two } from './tabs';

const BASE_TABS = ['Overview', 'Workers', 'Hours', 'Progress', 'History'] as const;
type Tab = (typeof BASE_TABS)[number] | 'Print';

/**
 * BPA-73: the Work Pack as one case view, read only. A summary panel and the lifecycle bar, five tabs (Overview, Workers, Hours, Progress, History; BPA-146: and Print for the groups that may read a print) and a side
 * panel of the open tasks from every group. Nothing here changes the Work Pack: the actions stay on each group's task screens. An unknown number says
 * "Work Pack not found". Since BPA-79 a Work Pack of a project the user does not have is refused by the backend (403): the page shows its text and nothing else.
 */
export function WorkPackDetail({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const [tab, setTab] = useState<Tab>('Overview');
  // "View print" opens the Print tab and scrolls it into view (BPA-146); a tab opened by hand does not scroll
  const panel = useRef<HTMLDivElement>(null);
  const [scrollToPrint, setScrollToPrint] = useState(false);
  useEffect(() => {
    if (scrollToPrint && tab === 'Print' && panel.current) {
      panel.current.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      setScrollToPrint(false);
    }
  }, [scrollToPrint, tab]);
  const query = useWorkPack(api, workpackNumber);
  const data = query.isError ? undefined : query.data; // BPA-137: never the old Work Pack under an error
  const { me } = useAuth();
  // BPA-146: the print of the Work Pack is a tab of its detail for the groups that may read it (the backend's 403 is the real check)
  const tabs: Tab[] = (me?.groups ?? []).some((g) => PRINT_GROUPS.includes(g)) ? [...BASE_TABS, 'Print'] : [...BASE_TABS];
  // BPA-126: Dashboard › Work Packs › WP-… (from the list) or Dashboard › Work Packs › Schedule › WP-… (from the Schedule page, carried in the router state)
  const from = (useLocation().state as { from?: string } | null)?.from;
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    ...(from === 'schedule' ? [{ label: 'Schedule', to: '/workpacks/schedule' }] : []),
    { label: workpackNumber },
  ]);

  return (
    <section aria-label={`Work Pack ${workpackNumber}`} className="work-pack-detail">
      <Breadcrumb />
      <div className="work-pack-detail__head">
        <h2>Work Pack {workpackNumber}</h2>
        {/* BPA-146: the print is one click from the top of the detail, whatever tab is open (shown when the Work Pack has a print and the user may read it) */}
        {data && 'detail' in data && data.detail.overview.print && tabs.includes('Print') ? (
          <Button
            className="button--primary work-pack-detail__print"
            onClick={() => {
              setTab('Print');
              setScrollToPrint(true);
            }}
          >
            View print
          </Button>
        ) : null}
      </div>
      <p>
        <Link to="/workpacks">Back to the Work Packs list</Link>
      </p>
      <QueryStatus query={query} isFailed={(d) => d === null} />
      {data && 'notFound' in data ? <p>Work Pack not found</p> : null}
      {data && 'forbidden' in data ? <ErrorMessage text={data.forbidden} /> : null}
      {data && 'detail' in data ? (
        <div className="work-pack-detail__body">
          <div className="work-pack-detail__main">
            <dl className="context-panel">
              <dt>Status</dt>
              <dd>{data.detail.summary.status}</dd>
              <dt>Assignment state</dt>
              <dd>{data.detail.summary.assignmentState ?? EMPTY}</dd>
              <dt>Activity</dt>
              <dd>{data.detail.summary.activityRef}</dd>
              <dt>Project</dt>
              <dd>{data.detail.summary.projectRef}</dd>
              <dt>Drawing</dt>
              <dd>{data.detail.summary.drawingRef}</dd>
              <dt>Department</dt>
              <dd>{data.detail.summary.departmentRef}</dd>
              <dt>Planned</dt>
              <dd>
                {data.detail.summary.plannedStartDate
                  ? `${showDate(data.detail.summary.plannedStartDate)} to ${showDate(data.detail.summary.plannedEndDate ?? undefined)}`
                  : EMPTY}
              </dd>
              <dt>Approved %</dt>
              <dd>{two(data.detail.summary.approvedPct)}</dd>
              <dt>Earned MH (activity)</dt>
              <dd>{two(data.detail.summary.earnedManhours)}</dd>
            </dl>
            <LifecycleBar status={data.detail.summary.status} />
            <div role="tablist" aria-label="Work Pack sections" className="tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  id={`tab-${t}`}
                  aria-selected={tab === t}
                  aria-controls={tab === t ? `panel-${t}` : undefined}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <div ref={panel} role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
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
            </div>
          </div>
          <OpenTasksPanel api={api} workpackNumber={workpackNumber} />
        </div>
      ) : null}
    </section>
  );
}
