const RING_SLICES = 7;
const OTHER_COLOR = '#c9ced6';

export type DonutRow = { label: string; value: string; share: number; color: string; onOpen?: () => void };

/**
 * The donut and its rows (BPA-127, "Tasks pending"): a conic-gradient ring with the total and its unit in the middle, and one row per type with a colour dot, its label and its value.
 * With more than 7 rows the ring shows the largest ones and one grey "Other" slice (a ring of 100 slices cannot be read); the row list scrolls inside its box and still lists every row.
 * `share` is the part of the ring (0 when the row is not a count, for example hours). The ring has a text alternative; each row is a button when it opens a screen.
 */
export function DonutCard({ total, unit, alt, rows }: { total: number; unit: string; alt: string; rows: DonutRow[] }) {
  const sum = rows.reduce((s, r) => s + r.share, 0);
  const many = rows.length > RING_SLICES + 1;
  const largest = many ? new Set([...rows].sort((a, b) => b.share - a.share).slice(0, RING_SLICES)) : undefined;
  const colorOf = (r: DonutRow) => (largest && !largest.has(r) ? OTHER_COLOR : r.color);
  let at = 0;
  const slices = largest
    ? [
        ...rows.filter((r) => largest.has(r)),
        { ...rows[0], share: rows.filter((r) => !largest.has(r)).reduce((s, r) => s + r.share, 0), color: OTHER_COLOR },
      ]
    : rows;
  const stops = slices
    .filter((r) => r.share > 0)
    .map((r) => {
      const from = (at / sum) * 100;
      at += r.share;
      return `${r.color} ${from}% ${(at / sum) * 100}%`;
    });
  const ring = sum > 0 ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(var(--border) 0 100%)';
  return (
    <div className="donut-card">
      <div role="img" aria-label={alt} className="donut" style={{ background: ring }}>
        <div className="donut__hole">
          <strong>{total}</strong>
          <span>{unit}</span>
        </div>
      </div>
      <div className="donut-card__rows" data-many={many || undefined}>
        {rows.map((r) =>
          r.onOpen ? (
            <button key={r.label} type="button" className="donut-row" onClick={r.onOpen}>
              <span className="donut-row__dot" style={{ background: colorOf(r) }} aria-hidden="true" />
              <span className="donut-row__label">{r.label}</span>
              <strong>{r.value}</strong>
            </button>
          ) : (
            <div key={r.label} className="donut-row">
              <span className="donut-row__dot" style={{ background: colorOf(r) }} aria-hidden="true" />
              <span className="donut-row__label">{r.label}</span>
              <strong>{r.value}</strong>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
