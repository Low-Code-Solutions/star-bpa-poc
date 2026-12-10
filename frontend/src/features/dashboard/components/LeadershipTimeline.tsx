import { useMemo, useState } from 'react';
import { useBusinessDate } from '@/features/reference-data';
import { apiClient } from '@/services/apiClient';
import { showDate } from '@/utils/dates';
import { QueryStatus } from '@/components/common/StateView';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { useDashboardProjects, useDashboardWorkPackHours } from '../hooks/useDashboardReads';
import { timeline } from '../reports/timeline';

/**
 * The Timeline of the Leadership Project list (BPA-118 PR 2; docs/ui-prototype/02-Leadership-dashboard.html): a bar per project from the first Work Pack start to the last end, the fill is the earned %,
 * the chevron shows the Work Packs; the line is today (the business date). A Work Pack with no schedule (a Draft) has no bar. The week numbers of the prototype's axis are not drawn: the axis states dates.
 */
/** The page shown, kept inside the pages there are. */
const at = (total: number, page: number) => Math.min(page, Math.max(0, Math.ceil(total / PAGE_SIZE) - 1));

export function LeadershipTimeline() {
  const projects = useDashboardProjects();
  const packs = useDashboardWorkPackHours('');
  const api = useMemo(() => apiClient(), []);
  const today = useBusinessDate(api);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const model =
    projects.data && packs.data && today
      ? timeline({
          workpacks: (packs.data.rows ?? []).map((r) => ({
            workpackNumber: r.workpackNumber,
            projectRef: r.projectRef,
            status: r.status ?? '',
            plannedStart: r.plannedStart,
            plannedEnd: r.plannedEnd,
            estimatedHours: r.estimatedHours,
            earnedHours: r.earnedHours,
          })),
          projects: projects.data.rows.map((p) => ({ projectRef: p.projectRef, name: p.name })),
          today,
        })
      : undefined;
  const toggle = (ref: string) => setExpanded((e) => (e.includes(ref) ? e.filter((x) => x !== ref) : [...e, ref]));
  return (
    <div className="timeline">
      <QueryStatus query={packs} cards={1} />
      {model ? (
        model.rows.length === 0 ? (
          <p className="section-panel__sub">No Work Pack has a schedule yet.</p>
        ) : (
          <>
            <div className="timeline__row timeline__axis">
              <span>Projects · chevron shows Work Packs</span>
              <span>
                <span>{showDate(model.axis.from)}</span>
                <span>{showDate(model.axis.to)}</span>
              </span>
            </div>
            {model.rows.slice(at(model.rows.length, page) * PAGE_SIZE, (at(model.rows.length, page) + 1) * PAGE_SIZE).map((r) => (
              <div key={r.projectRef}>
                <div className="timeline__row">
                  <span>
                    <button
                      type="button"
                      aria-expanded={expanded.includes(r.projectRef)}
                      className="timeline__toggle"
                      aria-label={`${expanded.includes(r.projectRef) ? 'Hide' : 'Show'} Work Packs of ${r.name}`}
                      onClick={() => toggle(r.projectRef)}
                    >
                      <span className="timeline__chev" aria-hidden="true" />
                    </button>
                    <span className="timeline__name">{r.name}</span>
                  </span>
                  <span className="timeline__track">
                    <span
                      className="timeline__bar"
                      style={{ left: `${r.leftPct}%`, width: `${r.widthPct}%` }}
                      title={`${showDate(r.start)} to ${showDate(r.end)} · ${r.earnedPct}% earned`}
                    >
                      <span className="timeline__fill" style={{ width: `${r.earnedPct}%` }} />
                    </span>
                    <span className="timeline__today" style={{ left: `${model.todayPct}%` }} aria-hidden="true" />
                  </span>
                </div>
                {expanded.includes(r.projectRef)
                  ? r.workpacks.map((w) => (
                      <div key={w.workpackNumber} className="timeline__row timeline__row--wp">
                        <span>{w.workpackNumber}</span>
                        <span className="timeline__track">
                          <span
                            className="timeline__bar"
                            style={{ left: `${w.leftPct}%`, width: `${w.widthPct}%` }}
                            title={`${w.status} · ${w.earnedPct}% earned`}
                          >
                            <span className="timeline__fill" style={{ width: `${w.earnedPct}%` }} />
                          </span>
                          <span className="timeline__today" style={{ left: `${model.todayPct}%` }} aria-hidden="true" />
                        </span>
                      </div>
                    ))
                  : null}
              </div>
            ))}
            <Pager page={at(model.rows.length, page)} total={model.rows.length} onChange={setPage} />
            <span className="section-panel__sub">Bar = first start to last end · fill = earned % · line = today</span>
          </>
        )
      ) : null}
    </div>
  );
}
