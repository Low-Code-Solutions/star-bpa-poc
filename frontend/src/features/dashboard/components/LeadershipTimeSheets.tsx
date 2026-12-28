import { Fragment, useMemo, useState } from 'react';
import { KpiTile } from '@/components/common/KpiTile';
import { Pager } from '@/components/common/Pager';
import { SectionPanel } from '@/components/common/SectionPanel';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardProjects, useDashboardTimeSheets, useDashboardWork } from '../hooks/useDashboardReads';
import { isoWeek } from '../reports/progress';
import {
  GRID_SORTS,
  GRID_UNITS,
  GRID_VIEWS,
  STATUSES,
  compact,
  timeSheetGrid,
  weekOfDate,
  type GridSort,
  type GridUnit,
  type GridView,
  type SheetRow,
  type SheetStatus,
} from '../reports/timesheets';
import { DataDrawer, type DrawerData } from './DataDrawer';
import { PALETTE } from '@/styles/palette';

const NUM = new Intl.NumberFormat('en-US');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
const shortId = (id: string) => (UUID.test(id) ? `TS-${id.slice(0, 8).toUpperCase()}` : id);
const DOT: Record<SheetStatus, string> = {
  Draft: '#98a2b3',
  'With Timekeeper': PALETTE.blueMid,
  'With Production Supervisor': PALETTE.primary,
  'With PPC Team': PALETTE.primaryDark,
  Returned: '#d64545',
  Approved: '#2e9a5e',
};
const RGB: Record<SheetStatus, string> = {
  Draft: '152,162,179',
  'With Timekeeper': '40,156,193',
  'With Production Supervisor': '40,156,193',
  'With PPC Team': '40,156,193',
  Returned: '214,69,69',
  Approved: '46,154,94',
};
const STEP: Record<string, string> = { Timekeeper: 'Timekeeper', ProductionSupervisor: 'Production Supervisor', Ppc: 'PPC Team' };
const PAGE = 25;

type ApiRow = {
  id: string;
  workpackNumber: string;
  projectRef?: string;
  yardSupervisor?: string;
  workDate: string;
  hours: number;
  status: SheetStatus;
  phase: string;
  waitingHours?: number;
  returnedBy?: string;
  returnReason?: string;
};

/**
 * The Leadership Time sheets screen (docs/ui-prototype/02-Leadership-dashboard.html): the Production Time Sheet heat table (hours or time sheets by status for each Project, Facility Type or Yard Supervisor,
 * a cell opens the rows behind it), a tile per status, and the Time sheets table (search, sortable headers, 25 a page, who returned a sheet and why).
 */
export function LeadershipTimeSheets() {
  const read = useDashboardTimeSheets('');
  const projects = useDashboardProjects();
  const work = useDashboardWork('');
  const [view, setView] = useState<GridView>('Project');
  const [unit, setUnit] = useState<GridUnit>('Hours');
  const [sort, setSort] = useState<GridSort>('Most waiting');
  const [drawer, setDrawer] = useState<DrawerData | null>(null);
  const rows = useMemo(() => (read.data?.rows ?? []) as ApiRow[], [read.data]);
  const facility = useMemo(
    () => new Map((projects.data?.rows ?? []).map((p) => [p.projectRef, p.facilityType])),
    [projects.data],
  );
  const grid = useMemo(
    () => timeSheetGrid(rows as SheetRow[], view, unit, sort, (p) => facility.get(p)),
    [rows, view, unit, sort, facility],
  );
  const lastWeek = work.data?.progress?.lastWeekEnding;
  const show = (n: number) => (unit === 'Hours' ? compact(n) : NUM.format(n));
  const open = (title: string, list: ApiRow[]) =>
    setDrawer({
      title,
      rule:
        unit === 'Hours'
          ? 'The time sheet lines behind the figure, with the hours of each.'
          : 'The time sheets behind the count.',
      head: ['Time sheet', 'Work Pack', 'Project', 'Hours', 'Status', 'Waiting'],
      rows: list.map((r) => [
        shortId(r.id),
        r.workpackNumber,
        r.projectRef ?? '—',
        `${NUM.format(r.hours)} h`,
        r.status,
        r.waitingHours !== undefined ? `${r.waitingHours} h` : '—',
      ]),
    });
  return (
    <>
      <SectionPanel
        id="h-ts"
        title="Production Time Sheet"
        icon="clock"
        note={
          <>
            <strong>Business value:</strong> Every hour has a status; hours stuck at Timekeeper, Production Supervisor and PPC
            Team before they are paid are visible.
          </>
        }
        actions={lastWeek ? <span className="pill pill--good">{`Week ${isoWeek(lastWeek)} · Locked`}</span> : null}
      >
        <QueryStatus query={read} cards={1} />
        {read.data ? (
          <>
            <div className="ts-tools">
              <label className="pw-card__pick">
                Rows
                <select aria-label="Rows" value={view} onChange={(e) => setView(e.target.value as GridView)}>
                  {GRID_VIEWS.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="pw-card__pick">
                Sort
                <select aria-label="Sort rows" value={sort} onChange={(e) => setSort(e.target.value as GridSort)}>
                  {GRID_SORTS.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <span className="ts-tools__unit" role="group" aria-label="Show">
                {GRID_UNITS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    className={u === unit ? 'seg-btn seg-btn--on' : 'seg-btn'}
                    aria-pressed={u === unit}
                    onClick={() => setUnit(u)}
                  >
                    {u}
                  </button>
                ))}
              </span>
            </div>
            <div className="ts-heat">
              <table aria-label="Production Time Sheet heatmap">
                <thead>
                  <tr>
                    <th scope="col">{view}</th>
                    {STATUSES.map((s) => (
                      <th key={s} scope="col">
                        <i style={{ background: DOT[s] }} aria-hidden="true" />
                        {s}
                        <small>{`${show(grid.totals.find((t) => t.status === s)?.[unit === 'Hours' ? 'hours' : 'count'] ?? 0)} ${unit === 'Hours' ? 'h' : 'sheets'}`}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.rows.length === 0 ? (
                    <tr>
                      <td colSpan={STATUSES.length + 1}>No time sheets in the selected dates.</td>
                    </tr>
                  ) : (
                    grid.rows.map((g) => (
                      <tr key={g.label}>
                        <th scope="row">{g.label}</th>
                        {g.cells.map((c) => {
                          const k = c.value / grid.max;
                          return (
                            <td key={c.status}>
                              {c.value > 0 ? (
                                <button
                                  type="button"
                                  className="ts-heat__cell"
                                  aria-label={`${g.label}, ${c.status}: ${unit === 'Hours' ? `${NUM.format(Math.round(c.hours))} h` : `${c.count} time sheets`}`}
                                  style={{
                                    background: `rgba(${RGB[c.status]},${(0.12 + k * 0.78).toFixed(2)})`,
                                    color: k > 0.6 ? '#fff' : PALETTE.text,
                                  }}
                                  onClick={() => open(`${g.label} · ${c.status}`, c.rows as ApiRow[])}
                                >
                                  {show(c.value)}
                                </button>
                              ) : (
                                <span className="ts-heat__empty">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="kpi-grid kpi-grid--six">
              {grid.totals.map((t) => (
                <KpiTile
                  key={t.status}
                  label={t.status}
                  dot={DOT[t.status]}
                  value={t.count > 0 ? `${NUM.format(Math.round(t.hours))} h` : '—'}
                  sub={`${NUM.format(t.count)} time sheets`}
                />
              ))}
            </div>
          </>
        ) : null}
      </SectionPanel>
      {read.data ? <SheetsTable rows={rows} /> : null}
      {drawer ? <DataDrawer kicker="Time sheets" data={drawer} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

type Key = 'id' | 'workpackNumber' | 'projectRef' | 'week' | 'phase' | 'yardSupervisor' | 'hours' | 'status' | 'waitingHours';
const COLUMNS: { key: Key; label: string }[] = [
  { key: 'id', label: 'Time sheet' },
  { key: 'workpackNumber', label: 'Work Pack' },
  { key: 'projectRef', label: 'Project' },
  { key: 'week', label: 'Week' },
  { key: 'phase', label: 'Phase' },
  { key: 'yardSupervisor', label: 'Yard Supervisor' },
  { key: 'hours', label: 'Hours' },
  { key: 'status', label: 'Status' },
  { key: 'waitingHours', label: 'Waiting' },
];

function SheetsTable({ rows }: { rows: ApiRow[] }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: Key; down: boolean } | null>(null);
  const valueOf = (r: ApiRow, k: Key): string | number =>
    k === 'week' ? weekOfDate(r.workDate) : k === 'id' ? shortId(r.id) : (r[k] ?? '');
  const term = search.trim().toLowerCase();
  const list = rows
    .filter(
      (r) =>
        !term ||
        [shortId(r.id), r.workpackNumber, r.projectRef, r.phase, r.yardSupervisor, r.status, r.returnedBy, r.returnReason]
          .join(' ')
          .toLowerCase()
          .includes(term),
    )
    .sort((a, b) => b.workDate.localeCompare(a.workDate) || a.workpackNumber.localeCompare(b.workpackNumber)); // newest first
  if (sort) {
    list.sort((a, b) => {
      const x = valueOf(a, sort.key);
      const y = valueOf(b, sort.key);
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.down ? -d : d;
    });
  }
  const at = Math.min(page, Math.max(0, Math.ceil(list.length / PAGE) - 1));
  const shown = list.slice(at * PAGE, (at + 1) * PAGE);
  return (
    <section aria-label="Time sheets" className="paged-list paged-list--workers">
      <div className="paged-list__bar crews__bar">
        <h3 className="crews__title">Time sheets</h3>
        <input
          type="search"
          aria-label="Search this table"
          placeholder="Search this table"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
      </div>
      <div className="tbox">
        <table aria-label="Time sheets" className="list-table">
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} aria-sort={sort?.key === c.key ? (sort.down ? 'descending' : 'ascending') : undefined}>
                  <button
                    type="button"
                    className="sort-head"
                    onClick={() => setSort(sort?.key === c.key ? { key: c.key, down: !sort.down } : { key: c.key, down: false })}
                  >
                    {c.label}
                    <span aria-hidden="true">{sort?.key === c.key ? (sort.down ? ' ▼' : ' ▲') : ' ↕'}</span>
                  </button>
                </th>
              ))}
              <th>Returned by · reason</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length + 1}>Nothing matches your search.</td>
              </tr>
            ) : (
              shown.map((r) => (
                <Fragment key={r.id}>
                  <tr>
                    <td>{shortId(r.id)}</td>
                    <td>{r.workpackNumber}</td>
                    <td>{r.projectRef ?? '—'}</td>
                    <td>{`W${weekOfDate(r.workDate)}`}</td>
                    <td>{r.phase}</td>
                    <td>{r.yardSupervisor ?? '—'}</td>
                    <td>{`${NUM.format(r.hours)} h`}</td>
                    <td>
                      <span
                        className={
                          r.status === 'Returned' ? 'pill pill--bad' : r.status === 'Approved' ? 'pill pill--good' : 'pill'
                        }
                      >
                        {r.status}
                      </span>
                    </td>
                    <td>{r.waitingHours !== undefined ? `${r.waitingHours} h` : '—'}</td>
                    <td>{r.returnedBy ? `${STEP[r.returnedBy] ?? r.returnedBy} · ${r.returnReason ?? ''}` : '—'}</td>
                  </tr>
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pager page={at} total={list.length} pageSize={PAGE} onChange={setPage} />
    </section>
  );
}
