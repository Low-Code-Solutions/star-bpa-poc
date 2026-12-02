import { useState } from 'react';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { DemoChip } from '@/components/common/SectionPanel';
import { QueryStatus } from '@/components/common/StateView';

/** The template's empty text of a list (03-Personas-all.html :341; C18). */
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

export type PagedItem = ListRow & { text: string };

/**
 * The table block of the Man-hours and Manpower pages (BPA-136; 03-Personas-all.html list screens): a toolbar with the search box, the table and the pager "x-y of n", in a region named
 * by the caller. Its rows come from a WireMock read (no endpoint exists, C20), so it carries the "Demo data" chip. The search is client-side; a search of only spaces is no filter (BPA-129).
 * A failing read shows its error here only: the sections above it are separate reads.
 */
export function PagedList({
  region,
  tone,
  tableLabel,
  columns,
  searchLabel,
  query,
  items,
  demo = true,
}: {
  region: string;
  tone: 'hours' | 'workers';
  tableLabel: string;
  columns: string[];
  searchLabel: string;
  query: Parameters<typeof QueryStatus>[0]['query'];
  items: PagedItem[] | undefined;
  /** The "Demo data" chip: on unless the rows come from the backend (the Work Pack hours since BPA-140). */
  demo?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [requested, setPage] = useState(0);
  const term = search.trim().toLowerCase();
  const matching = (items ?? []).filter((i) => !term || i.text.toLowerCase().includes(term));
  const page = Math.min(requested, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1)); // the rows can shrink under a later read
  const shown = matching.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return (
    <section aria-label={region} className={`paged-list paged-list--${tone}`}>
      <div className="paged-list__bar">
        <input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        {demo ? <DemoChip /> : null}
      </div>
      <QueryStatus query={query} cards={1} />
      {items ? <ListTable label={tableLabel} columns={columns} rows={shown} empty={NOTHING} /> : null}
      {items ? <Pager page={page} total={matching.length} onChange={setPage} /> : null}
    </section>
  );
}
