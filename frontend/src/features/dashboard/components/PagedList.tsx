import { useState, type ReactNode } from 'react';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';
import { QueryStatus } from '@/components/common/StateView';

/** The template's empty text of a list (03-Personas-all.html :341; C18). */
const NOTHING = 'Nothing matches your search or filters. Clear filters or widen the date range.';

export type PagedItem = ListRow & { text: string };

/**
 * The table block of the Man-hours and Manpower pages (BPA-136; 03-Personas-all.html list screens): a toolbar with the search box, the table and the pager "x-y of n", in a region named
 * by the caller. The search is client-side; a search of only spaces is no filter (BPA-129).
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
  tools,
}: {
  region: string;
  tone: 'hours' | 'workers';
  tableLabel: string;
  columns: string[];
  searchLabel: string;
  query: Parameters<typeof QueryStatus>[0]['query'];
  items: PagedItem[] | undefined;
  /** BPA-148: tool pills at the right of the search box (the Man-hours page of the PPC Team: Hour Journal, FMS files) */
  tools?: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [requested, setPage] = useState(0);
  const term = search.trim().toLowerCase();
  const matching = (items ?? []).filter((i) => !term || i.text.toLowerCase().includes(term));
  const page = Math.min(requested, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1)); // the rows can shrink under a later read
  const shown = matching.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return (
    <section aria-label={region} className={`paged-list paged-list--${tone}`}>
      <div className={tools ? 'paged-list__bar paged-list__bar--tools' : 'paged-list__bar'}>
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
        {tools}
      </div>
      <QueryStatus query={query} cards={1} />
      {items ? <ListTable label={tableLabel} columns={columns} rows={shown} empty={NOTHING} /> : null}
      {items ? <Pager page={page} total={matching.length} onChange={setPage} /> : null}
    </section>
  );
}
