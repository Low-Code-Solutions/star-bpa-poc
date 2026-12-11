import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/common/Icon';

const PAGE = 20;

/** `links[i]` is the path that the eye of row i opens (a Work Pack or a project page); a row with none has no eye. */
export type DrawerData = {
  title: string;
  rule: string;
  head: string[];
  rows: string[][];
  links?: (string | null)[];
  /** figures shown as tiles above the rule (the phase drawer: Earned, Plan, Actual h) */
  stats?: { label: string; value: string }[];
};

/**
 * The side panel of the Leadership dashboard, as the prototype draws it (docs/ui-prototype/02-Leadership-dashboard.html; BPA-148, Ahsan, 10 Dec 2026): the kicker and the title with a × at the right, the rule in
 * words, a search with its icon, the rows in a boxed table with a sticky header and an eye on each row that has a page to open, and "1–20 of N" with ‹ Previous and Next ›. The page is dimmed behind it; a click on
 * the dim part, the × or Esc closes it and focus returns to what opened it.
 */
export function DataDrawer({ kicker, data, onClose }: { kicker: string; data: DrawerData; onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => opener?.focus();
  }, []);
  const q = query.trim().toLowerCase();
  // the indexes of the rows that match, so a row keeps its link when the search narrows the list
  const kept = useMemo(
    () => data.rows.map((_, i) => i).filter((i) => !q || data.rows[i].some((c) => c.toLowerCase().includes(q))),
    [data.rows, q],
  );
  const pages = Math.max(1, Math.ceil(kept.length / PAGE));
  const at = Math.min(page, pages - 1);
  const shown = kept.slice(at * PAGE, (at + 1) * PAGE);
  const hasLinks = (data.links ?? []).some(Boolean);
  const first = at * PAGE + 1;
  const last = Math.min(kept.length, (at + 1) * PAGE);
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
        {data.stats ? (
          <div className="data-drawer__stats">
            {data.stats.map((t) => (
              <div key={t.label}>
                <span>{t.label}</span>
                <strong>{t.value}</strong>
              </div>
            ))}
          </div>
        ) : null}
        <p className="data-drawer__rule">{data.rule}</p>
        {data.rows.length > 0 ? (
          <>
            <label className="data-drawer__search">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
              <input
                type="search"
                aria-label="Search the rows"
                placeholder="Search this list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <div className="tbox data-drawer__table">
              <table className="list-table">
                <thead>
                  <tr>
                    {data.head.map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                    {hasLinks ? (
                      <th scope="col">
                        <span className="visually-hidden">Open</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((i) => {
                    const link = data.links?.[i];
                    return (
                      <tr key={i}>
                        {data.rows[i].map((c, j) => (
                          <td key={j}>{c}</td>
                        ))}
                        {hasLinks ? (
                          <td>
                            {link ? (
                              <button
                                type="button"
                                className="row-action row-action--icon"
                                aria-label={`Open ${data.rows[i][0]}`}
                                title="Open"
                                onClick={() => navigate(link)}
                              >
                                <Icon name="eye" size={18} strokeWidth={1.8} />
                              </button>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {kept.length === 0 ? <p className="data-drawer__none">No rows match.</p> : null}
            </div>
            <div className="data-drawer__foot">
              <span>{kept.length ? `${first}–${last} of ${kept.length}` : 'No rows match'}</span>
              <span className="data-drawer__pager">
                <button type="button" className="button" disabled={at === 0} onClick={() => setPage(at - 1)}>
                  ‹ Previous
                </button>
                <button type="button" className="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>
                  Next ›
                </button>
              </span>
            </div>
          </>
        ) : (
          <p className="section-panel__sub">Nothing to show.</p>
        )}
      </div>
    </>
  );
}
