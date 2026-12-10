import { useEffect, useRef, useState } from 'react';

const PAGE = 20;

export type DrawerData = { title: string; rule: string; head: string[]; rows: string[][] };

/**
 * The drawer of the Leadership dashboard (BPA-118 PR 2; docs/ui-prototype/02-Leadership-dashboard.html, "Needs attention" and "Notifications"): a title, the rule in words, a search over the rows and 20
 * rows a page. Esc or "Close" closes it and focus returns to what opened it. The prototype's "Open ›" on a row is not built: a Work Pack has no page for leadership (plan question 2).
 */
export function DataDrawer({ kicker, data, onClose }: { kicker: string; data: DrawerData; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => opener?.focus();
  }, []);
  const q = query.trim().toLowerCase();
  const rows = q ? data.rows.filter((r) => r.some((c) => c.toLowerCase().includes(q))) : data.rows;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE, (at + 1) * PAGE);
  return (
    <>
      <button type="button" className="data-drawer-backdrop" aria-hidden="true" tabIndex={-1} onClick={onClose} />
      <div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label={data.title}
        tabIndex={-1}
        className="data-drawer"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <div className="data-drawer__head">
          <div>
            <span className="data-drawer__kicker">{kicker}</span>
            <h2>{data.title}</h2>
          </div>
          <button type="button" className="data-drawer__x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="section-panel__sub">{data.rule}</p>
        {data.rows.length > 0 ? (
          <>
            <input
              type="search"
              aria-label="Search the rows"
              placeholder="Search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
            <table className="list-table">
              <thead>
                <tr>
                  {data.head.map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={`${at}-${i}`}>
                    {r.map((c, j) => (
                      <td key={j}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 ? <p className="section-panel__sub">No rows match.</p> : null}
            {pages > 1 ? (
              <div className="data-drawer__pager">
                <button type="button" className="button" disabled={at === 0} onClick={() => setPage(at - 1)}>
                  Previous page
                </button>
                <span>{`Page ${at + 1} of ${pages}`}</span>
                <button type="button" className="button" disabled={at === pages - 1} onClick={() => setPage(at + 1)}>
                  Next page
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="section-panel__sub">Nothing to show.</p>
        )}
      </div>
    </>
  );
}
