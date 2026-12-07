import { useMemo, useState } from 'react';
import { useBusinessDate } from '@/features/reference-data';
import { apiClient } from '@/services/apiClient';
import { showDate } from '@/utils/dates';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardProjects, useDashboardWorkPackHours } from '../hooks/useDashboardReads';
import { timeline } from '../reports/timeline';

/**
 * The Timeline of the Leadership Project list (BPA-118 PR 2; docs/ui-prototype/02-Leadership-dashboard.html): a bar per project from the first Work Pack start to the last end, the fill is the earned %,
 * "▸" shows the Work Packs; the line is today (the business date). A Work Pack with no schedule (a Draft) has no bar. The week numbers of the prototype's axis are not drawn: the axis states dates.
 */
export function LeadershipTimeline() {
  const projects = useDashboardProjects();
  const packs = useDashboardWorkPackHours('');
  const api = useMemo(() => apiClient(), []);
  const today = useBusinessDate(api);
  const [expanded, setExpanded] = useState<string[]>([]);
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
              <span>Projects · ▸ shows Work Packs</span>
              <span>
                <span>{showDate(model.axis.from)}</span>
                <span>{showDate(model.axis.to)}</span>
              </span>
            </div>
            {model.rows.map((r) => (
              <div key={r.projectRef}>
                <div className="timeline__row">
                  <span>
                    <button
                      type="button"
                      aria-expanded={expanded.includes(r.projectRef)}
                      aria-label={`${expanded.includes(r.projectRef) ? 'Hide' : 'Show'} Work Packs of ${r.name}`}
                      onClick={() => toggle(r.projectRef)}
                    >
                      {expanded.includes(r.projectRef) ? '▾' : '▸'}
                    </button>{' '}
                    {r.name}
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
            <span className="section-panel__sub">Bar = first start to last end · fill = earned % · line = today</span>
          </>
        )
      ) : null}
    </div>
  );
}
