import { useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { Link } from 'react-router';
import { Pager } from '@/components/common/Pager';
import { SegmentedTabs } from '@/components/common/SegmentedTabs';
import { QueryStatus } from '@/components/common/StateView';
import { useDashboardManpower, useDashboardWorkers } from '../hooks/useDashboardReads';
import { LeadershipManpower } from './LeadershipSections';
import { PagedList, type PagedItem } from './PagedList';

const TABS = ['Overview', 'People'] as const;
const CREW_PAGE = 20;
const NUM = new Intl.NumberFormat('en-US');
type SortKey =
  'yardSupervisor' | 'projectRef' | 'crew' | 'directHire' | 'rental' | 'withHours' | 'approvedHours' | 'onLeaveNextWeek';
const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: 'yardSupervisor', label: 'Yard Supervisor', numeric: false },
  { key: 'projectRef', label: 'Project', numeric: false },
  { key: 'crew', label: 'Crew', numeric: true },
  { key: 'directHire', label: 'Direct Hire', numeric: true },
  { key: 'rental', label: 'Rental', numeric: true },
  { key: 'withHours', label: 'With hours', numeric: true },
  { key: 'approvedHours', label: 'Approved hours', numeric: true },
  { key: 'onLeaveNextWeek', label: 'On leave next week', numeric: true },
];

/**
 * The Manpower screen of Leadership (docs/ui-prototype/02-Leadership-dashboard.html): an Overview tab (the Manpower section, then the crews by yard supervisor; a crew opens the People tab for that supervisor)
 * and a People tab (the Workers with hours, each with its project and Work Pack and phase; optionally grouped by yard supervisor).
 */
export function LeadershipManpowerPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const [yard, setYard] = useState<string | null>(null);
  return (
    <>
      <SegmentedTabs label="Manpower view" options={TABS} value={tab} onChange={setTab} />
      {tab === 'Overview' ? (
        <>
          <LeadershipManpower headless={false} />
          <CrewsTable
            onOpen={(supervisor) => {
              setYard(supervisor);
              setTab('People');
            }}
          />
        </>
      ) : (
        <PeopleTable yard={yard} onClear={() => setYard(null)} />
      )}
    </>
  );
}

function CrewsTable({ onOpen }: { onOpen: (supervisor: string) => void }) {
  const read = useDashboardManpower('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; down: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const term = search.trim().toLowerCase();
  const rows = (read.data?.crews ?? []).filter(
    (c) => !term || `${c.yardSupervisor} ${c.projectRef}`.toLowerCase().includes(term),
  );
  if (sort) {
    const col = COLUMNS.find((c) => c.key === sort.key);
    rows.sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      const d = col?.numeric ? Number(x) - Number(y) : String(x).localeCompare(String(y));
      return sort.down ? -d : d;
    });
  }
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / CREW_PAGE) - 1));
  const shown = rows.slice(at * CREW_PAGE, (at + 1) * CREW_PAGE);
  return (
    <section aria-label="Crews by Yard Supervisor" className="paged-list paged-list--workers">
      <div className="paged-list__bar crews__bar">
        <h3 className="crews__title">Crews by Yard Supervisor · click a crew to see its workers</h3>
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
      <QueryStatus query={read} cards={1} />
      {read.data ? (
        <div className="tbox">
          <table aria-label="Crews by Yard Supervisor" className="list-table">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} aria-sort={sort?.key === c.key ? (sort.down ? 'descending' : 'ascending') : undefined}>
                    <button
                      type="button"
                      className="sort-head"
                      onClick={() =>
                        setSort(sort?.key === c.key ? { key: c.key, down: !sort.down } : { key: c.key, down: false })
                      }
                    >
                      {c.label}
                      <span aria-hidden="true">{sort?.key === c.key ? (sort.down ? ' ▼' : ' ▲') : ' ↕'}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length}>No crews in the selected projects.</td>
                </tr>
              ) : (
                shown.map((c) => (
                  <tr key={`${c.yardSupervisor}|${c.projectRef}`}>
                    <td>
                      <button type="button" className="crews__link" onClick={() => onOpen(c.yardSupervisor)}>
                        {c.yardSupervisor}
                      </button>
                    </td>
                    <td>{c.projectRef}</td>
                    <td>{c.crew}</td>
                    <td>{c.directHire}</td>
                    <td>{c.rental}</td>
                    <td>{c.withHours}</td>
                    <td>{c.approvedHours > 0 ? `${NUM.format(Math.round(c.approvedHours))} h` : '—'}</td>
                    <td>{c.onLeaveNextWeek}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}
      <Pager page={at} total={rows.length} pageSize={CREW_PAGE} onChange={setPage} />
    </section>
  );
}

function PeopleTable({ yard, onClear }: { yard: string | null; onClear: () => void }) {
  const read = useDashboardWorkers('');
  const [group, setGroup] = useState(false);
  const all = read.data?.rows ?? [];
  const list = all
    .filter((w) => yard === null || w.yardSupervisor === yard)
    .sort((a, b) => (group ? (a.yardSupervisor ?? '').localeCompare(b.yardSupervisor ?? '') : 0) || b.hours - a.hours);
  const items: PagedItem[] | undefined = read.data
    ? list.map((w) => ({
        key: w.badgeNo,
        action: (
          <Link
            className="row-action row-action--icon"
            title="View"
            to={`/manpower/${w.badgeNo}`}
            aria-label={`View Worker ${w.badgeNo}`}
          >
            <Icon name="eye" size={18} strokeWidth={1.8} />
          </Link>
        ),
        text: `${w.badgeNo} ${w.name} ${w.position} ${w.employeeType} ${w.department ?? ''} ${w.yardSupervisor ?? ''} ${w.projectRef ?? ''} ${w.workpackPhase ?? ''}`,
        cells: [
          w.badgeNo,
          <strong key="n">{w.name}</strong>,
          w.position,
          w.employeeType,
          w.department ?? '—',
          w.yardSupervisor ?? '—',
          w.projectRef ?? '—',
          w.workpackPhase ?? '—',
          `${NUM.format(Math.round(w.hours))} h`,
        ],
      }))
    : undefined;
  return (
    <>
      <div className="crews__tools">
        <strong>{`People · ${NUM.format(list.length)} of ${NUM.format(all.length)} with hours in the period`}</strong>
        {yard !== null ? (
          <button type="button" className="chip" onClick={onClear} aria-label={`Clear Yard Supervisor: ${yard}`}>
            {`Yard Supervisor: ${yard} ×`}
          </button>
        ) : null}
        <button
          type="button"
          className={group ? 'seg-btn seg-btn--on' : 'seg-btn'}
          aria-pressed={group}
          onClick={() => setGroup(!group)}
        >
          Group by Yard Supervisor
        </button>
      </div>
      <PagedList
        tone="workers"
        region="People"
        tableLabel="People"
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
        searchLabel="Search this table"
        query={read}
        items={items}
      />
    </>
  );
}
