import { useState } from 'react';
import { useNavigate } from 'react-router';
import { SectionPanel } from '@/components/common/SectionPanel';
import { QueryStatus } from '@/components/common/StateView';
import { DataDrawer, type DrawerData } from './DataDrawer';
import { useDashboardFilters } from '../DashboardFilters';
import { useDashboardProjects } from '../hooks/useDashboardReads';
import {
  OVERRUN_BY,
  OVERRUN_SORTS,
  overrunRows,
  phaseCards,
  weeklyBars,
  type OverrunBy,
  type OverrunSort,
} from '../reports/manhours';
import { isoWeek } from '../reports/progress';
import { hours, useProgress, useUtilizationPct } from './LeadershipSections';
import { PALETTE } from '@/styles/palette';

const NUM = new Intl.NumberFormat('en-US');
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${NUM.format(Math.abs(Math.round(n)))} h`;

/**
 * Man-hours and progress of the Leadership Man-hours page (docs/ui-prototype/02-Leadership-dashboard.html): the figures at the last Locked week with the verdict, the earned / plan / actual bar, the weekly
 * bars (nine weeks, the open week dashed) and the projects ranked by overrun (actual minus earned, to date), by Project or Facility Type.
 */
export function LeadershipManHours() {
  const { hoursRead, d, at, lastWeekEnding, figures, ready } = useProgress();
  const util = useUtilizationPct();
  const m = at ?? d;
  const estimated = m?.estimatedHours ?? 0;
  const week = lastWeekEnding ? isoWeek(lastWeekEnding) : undefined;
  const bad = figures.behindPoints > 0;
  const pct = (v?: number) => (v !== undefined && estimated > 0 ? ` (${Math.round((v / estimated) * 100)}%)` : '');
  return (
    <SectionPanel
      id="h-mh"
      title="Man-hours and progress"
      icon="clock"
      note={
        <>
          <strong>Business value:</strong> Estimated, earned and actual man-hours from approved figures, without spreadsheets.
        </>
      }
      actions={
        figures.verdict ? (
          <span className={bad ? 'pill pill--bad' : 'pill pill--good'}>
            {bad ? `Behind plan by ${NUM.format(figures.hoursToRecover)} h` : 'On or ahead of plan'}
          </span>
        ) : null
      }
    >
      <QueryStatus query={hoursRead} cards={1} />
      {ready && m ? (
        <>
          <div className="mh-strip">
            <span>
              <i style={{ background: '#98a2b3' }} />
              Estimated <strong>{hours(estimated)}</strong>
            </span>
            <span>
              <i style={{ background: '#2e9a5e' }} />
              Earned <strong>{m.earnedHours !== undefined ? `${hours(m.earnedHours)}${pct(m.earnedHours)}` : '–'}</strong>
            </span>
            <span>
              <i style={{ background: PALETTE.text }} />
              Plan <strong>{m.planHours !== undefined ? hours(m.planHours) : 'No plan data'}</strong>
            </span>
            <span>
              <i style={{ background: PALETTE.primary }} />
              Actual <strong>{hours(m.actualHours ?? 0)}</strong>
            </span>
            <span>
              <i style={{ background: '#8e6cc9' }} />
              Utilization <strong>{util !== undefined ? `${util}%` : '—'}</strong>
            </span>
          </div>
          <div
            className="pg-bars"
            role="img"
            aria-label={`Earned ${hours(m.earnedHours ?? 0)}, plan ${hours(m.planHours ?? 0)}, actual ${hours(m.actualHours ?? 0)} of ${hours(estimated)} estimated`}
          >
            <span className="pg-bars__track">
              <span className="pg-bars__earned" style={{ width: `${figures.bars.earned}%` }} />
              <span className="pg-bars__plan" title="Plan" style={{ left: `calc(${figures.bars.plan}% - 1px)` }} />
            </span>
            <span className="pg-bars__track pg-bars__track--thin">
              <span className="pg-bars__actual" style={{ width: `${figures.bars.actual}%` }} />
            </span>
          </div>
          <div className="mh-key">
            <span>Track = Estimated · green = Earned · blue line = Actual · dark tick = Plan (P6)</span>
            <span>
              {week !== undefined ? `Earned and plan at Week ${week} (latest locked), actual to date.` : 'No locked week yet.'}
            </span>
          </div>
          <div className="mh-grid">
            <WeeklyCard weekly={d?.weekly ?? []} />
            <OverrunCard />
          </div>
        </>
      ) : null}
    </SectionPanel>
  );
}

function WeeklyCard({
  weekly,
}: {
  weekly: { weekEnding: string; locked: boolean; earnedHours?: number; actualHours: number }[];
}) {
  const { bars, max } = weeklyBars(weekly);
  return (
    <div className="pw-card mh-weekly">
      <strong>Earned and actual each week</strong>
      <div
        className="mh-weekly__bars"
        role="img"
        aria-label={`Earned and actual each week: ${bars.map((b) => `${b.label} earned ${Math.round(b.earned ?? 0)} actual ${Math.round(b.actual)}`).join(', ')}`}
      >
        {bars.map((b) => (
          <div key={b.label} className={b.locked ? 'mh-weekly__col' : 'mh-weekly__col mh-weekly__col--open'}>
            <div className="mh-weekly__pair">
              <span
                className="mh-weekly__bar mh-weekly__bar--earned"
                style={{ height: `${((b.earned ?? 0) / max) * 100}%` }}
                title={`Earned ${Math.round(b.earned ?? 0)} h`}
              />
              <span
                className="mh-weekly__bar mh-weekly__bar--actual"
                style={{ height: `${(b.actual / max) * 100}%` }}
                title={`Actual ${Math.round(b.actual)} h`}
              />
            </div>
            <span>{b.label}</span>
          </div>
        ))}
      </div>
      <div className="mh-key">
        <span>
          <i style={{ background: '#2e9a5e' }} />
          Earned in week (locked weeks)
        </span>
        <span>
          <i style={{ background: PALETTE.primary }} />
          Actual approved in week
        </span>
      </div>
    </div>
  );
}

function OverrunCard() {
  const projects = useDashboardProjects();
  const { projects: selected } = useDashboardFilters();
  const navigate = useNavigate();
  const [by, setBy] = useState<OverrunBy>('Project');
  const [sort, setSort] = useState<OverrunSort>('Biggest overrun');
  const rows = overrunRows(
    (projects.data?.rows ?? []).filter((p) => selected.includes(p.projectRef)),
    by,
    sort,
  );
  const max = Math.max(1, ...rows.flatMap((r) => [r.estimated, r.earned, r.actual]));
  return (
    <div className="pw-card mh-overrun">
      <div className="pw-card__head">
        <strong>{`${by === 'Project' ? 'Projects' : 'Facility Types'} · ${sort.toLowerCase()} · ${rows.length}`}</strong>
        <span className="mh-overrun__picks">
          <label className="pw-card__pick">
            By
            <select aria-label="Group by" value={by} onChange={(e) => setBy(e.target.value as OverrunBy)}>
              {OVERRUN_BY.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="pw-card__pick">
            Sort
            <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as OverrunSort)}>
              {OVERRUN_SORTS.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </span>
      </div>
      <div className="mh-overrun__list">
        {rows.map((r) => (
          <button
            key={r.label}
            type="button"
            className="mh-overrun__row"
            disabled={r.ref === undefined}
            onClick={() => r.ref && navigate(`/projects/${r.ref}`)}
            aria-label={`${r.label}: estimated ${Math.round(r.estimated)} h, earned ${Math.round(r.earned)} h, actual ${Math.round(r.actual)} h, ${signed(r.overrun)}`}
          >
            <span className="mh-overrun__name">{r.label}</span>
            <span className="mh-overrun__track" aria-hidden="true">
              <span className="mh-overrun__est" style={{ width: `${(r.estimated / max) * 100}%` }} />
              <span
                className="mh-overrun__link"
                style={{
                  left: `${(Math.min(r.earned, r.actual) / max) * 100}%`,
                  width: `${(Math.abs(r.earned - r.actual) / max) * 100}%`,
                  background: r.overrun > 0 ? '#d64545' : '#2e9a5e',
                }}
              />
              <i className="mh-overrun__dot" style={{ left: `${(r.earned / max) * 100}%`, background: '#2e9a5e' }} />
              <i className="mh-overrun__dot" style={{ left: `${(r.actual / max) * 100}%`, background: PALETTE.primary }} />
            </span>
            <strong className={r.overrun > 0 ? 'mh-overrun__val mh-overrun__val--bad' : 'mh-overrun__val'}>
              {signed(r.overrun)}
            </strong>
          </button>
        ))}
      </div>
      <div className="mh-key">
        Grey track = Estimated · green dot = Earned · blue dot = Actual · red/green line = Actual minus earned
      </div>
    </div>
  );
}

/** Man-hours by phase: one card per phase with earned, plan and actual against the estimate, the verdict and the Work Packs by status. */
export function LeadershipPhases() {
  const { hoursRead, at, d, ready } = useProgress();
  const m = at ?? d;
  const cards = phaseCards(m?.phases ?? []);
  const [drawer, setDrawer] = useState<DrawerData | null>(null);
  const open = (c: (typeof cards)[number]) =>
    setDrawer({
      title: `${c.phase} · ${NUM.format(c.workpackTotal)} Work Packs`,
      rule: 'Phase man-hours from workpack_phase (every status, a Draft too); earned from the latest locked week; actual = approved time-sheet hours booked to this phase.',
      stats: [
        { label: 'Earned', value: c.earnedPct !== undefined ? `${c.earnedPct}%` : '–' },
        { label: 'Plan', value: c.planPct !== undefined ? `${c.planPct}%` : '–' },
        { label: 'Actual h', value: NUM.format(Math.round(c.actual ?? 0)) },
      ],
      head: ['Work Pack', 'Project', 'Status', 'Phase estimate'],
      rows: c.items.map((i) => [i.workpackNumber, i.projectRef, i.status, `${NUM.format(i.estimatedHours)} h`]),
      links: c.items.map((i) => `/workpacks/${i.workpackNumber}`),
    });
  return (
    <SectionPanel
      id="h-ph"
      title="Man-hours by phase"
      icon="chart"
      note={
        <>
          <strong>Business value:</strong> Shows which phase (Engineering, Cutting, Welding, Finishing) is behind or overrunning
          across the selected projects.
        </>
      }
      actions={
        <span className="section-panel__basis">
          Earned to latest locked week · actual to date · a phase takes its share of the plan by its estimate
        </span>
      }
    >
      <QueryStatus query={hoursRead} cards={1} />
      {ready && m ? (
        <>
          <div className="mh-key">
            <span>
              <i style={{ background: '#e4e7ec' }} />
              Estimated
            </span>
            <span>
              <i style={{ background: '#2e9a5e' }} />
              Earned (locked)
            </span>
            <span>
              <i style={{ background: PALETTE.text }} />
              Plan (P6)
            </span>
            <span>
              <i style={{ background: PALETTE.primary }} />
              Actual (approved)
            </span>
          </div>
          <div className="ph-grid">
            {cards.map((c) => (
              <div
                key={c.phase}
                className="pw-card ph-card ph-card--click"
                role="button"
                tabIndex={0}
                aria-label={`${c.phase} man-hours`}
                onClick={() => open(c)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open(c);
                  }
                }}
              >
                <div className="pw-card__head">
                  <strong>{c.phase}</strong>
                  {c.behind !== undefined ? (
                    <span className={c.behind > 0 ? 'pill pill--bad' : 'pill pill--good'}>
                      {c.behind > 0 ? `Behind plan ${c.behind} pts` : 'On plan'}
                    </span>
                  ) : null}
                </div>
                <div className="ph-card__figs">
                  <span>
                    Earned<strong>{c.earnedPct !== undefined ? `${c.earnedPct}%` : '–'}</strong>
                  </span>
                  <span>
                    Plan<strong>{c.planPct !== undefined ? `${c.planPct}%` : '–'}</strong>
                  </span>
                  <span>
                    Actual vs earned
                    <strong className={(c.actualVsEarnedPct ?? 0) > 0 ? 'ph-card__bad' : undefined}>
                      {c.actualVsEarnedPct !== undefined ? `${c.actualVsEarnedPct > 0 ? '+' : ''}${c.actualVsEarnedPct}%` : '–'}
                    </strong>
                  </span>
                </div>
                <div className="pg-bars">
                  <span className="pg-bars__track">
                    <span className="pg-bars__earned" style={{ width: `${c.earnedBar}%` }} />
                    <span className="pg-bars__plan" style={{ left: `calc(${c.planBar}% - 1px)` }} />
                  </span>
                  <span className="pg-bars__track pg-bars__track--thin">
                    <span className="pg-bars__actual" style={{ width: `${c.actualBar}%` }} />
                  </span>
                </div>
                <span className="ph-card__est">
                  {`Est ${hours(c.estimated)} · Earned ${c.earned !== undefined ? hours(c.earned) : '–'} · Plan ${c.plan !== undefined ? hours(c.plan) : '–'} · Actual ${hours(c.actual ?? 0)}`}
                </span>
                <span className="ph-card__status" aria-hidden="true">
                  {[
                    ['#b88a00', c.workpacks.draft],
                    [PALETTE.blueMid, c.workpacks.released],
                    [PALETTE.primary, c.workpacks.inProgress],
                    ['#2e9a5e', c.workpacks.completed],
                  ].map(([color, n], i) => (
                    <span key={i} style={{ background: color as string, flexGrow: n as number }} />
                  ))}
                </span>
                <span className="ph-card__wps">
                  {`${NUM.format(c.workpackTotal)} Work Packs · Draft ${c.workpacks.draft} · Released ${c.workpacks.released} · In Progress ${c.workpacks.inProgress} · Completed ${c.workpacks.completed}`}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {drawer ? <DataDrawer kicker="Work Pack phase" data={drawer} onClose={() => setDrawer(null)} /> : null}
    </SectionPanel>
  );
}
