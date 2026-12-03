/**
 * The pager of the list screens, as docs/ui-prototype draws it (BPA-136, BPA-146): a navigation "Pages" with "1–10 of N" (an en dash), "‹", up to five numbered page buttons around the
 * current one and "›"; ten rows a page. Drawn only when the list has more than one page.
 */
export const PAGE_SIZE = 10;
const WINDOW = 5;

export function Pager({
  page,
  total,
  pageSize = PAGE_SIZE,
  onChange,
}: {
  page: number;
  total: number;
  pageSize?: number; // BPA-131: the project page pages 8 rows a section
  onChange: (page: number) => void;
}) {
  if (total <= pageSize) {
    return null;
  }
  const pages = Math.ceil(total / pageSize);
  const first = page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  const start = Math.max(0, Math.min(page - 2, pages - WINDOW));
  const numbered = Array.from({ length: Math.min(WINDOW, pages) }, (_, i) => start + i);
  return (
    <div className="pager" role="navigation" aria-label="Pages">
      <span className="pager__range">{`${first}–${last} of ${total}`}</span>
      <button
        type="button"
        className="pager__btn"
        aria-label="Previous page"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        ‹
      </button>
      {numbered.map((p) => (
        <button
          key={p}
          type="button"
          className={p === page ? 'pager__btn pager__btn--current' : 'pager__btn'}
          aria-label={`Page ${p + 1}`}
          aria-current={p === page ? 'true' : undefined}
          onClick={() => onChange(p)}
        >
          {p + 1}
        </button>
      ))}
      <button
        type="button"
        className="pager__btn"
        aria-label="Next page"
        disabled={last >= total}
        onClick={() => onChange(page + 1)}
      >
        ›
      </button>
    </div>
  );
}
