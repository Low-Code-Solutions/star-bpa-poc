/** The pager of the list screens (docs/ui-prototype/03-Personas-all.html: "x-y of n", ten rows a page; BPA-136). Drawn only when the list has more than one page. */
export const PAGE_SIZE = 10;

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
  const first = page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="pager">
      <span>{`${first}-${last} of ${total}`}</span>
      <button type="button" disabled={page === 0} onClick={() => onChange(page - 1)}>
        Previous page
      </button>
      <button type="button" disabled={last >= total} onClick={() => onChange(page + 1)}>
        Next page
      </button>
    </div>
  );
}
