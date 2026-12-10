/** Totals of 10,000 and more are shortened (1.92M, 25.3K) so they fit inside the ring; the full figure is the tooltip. */
function shortTotal(total: number): string {
  return total >= 10000
    ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(total)
    : String(total);
}

/** The font size of the total so that it stays inside the hole (92 px): 24 px up to 4 characters, smaller after. */
function totalSize(text: string): number {
  return text.length <= 4 ? 24 : text.length <= 6 ? 18 : 15;
}

export type DonutRow = { label: string; value: string; share: number; color: string; onOpen?: () => void };

/**
 * The donut and its rows (BPA-127, "Tasks pending"): a conic-gradient ring with the total and its unit in the middle, and one row per type with a colour dot, its label and its value.
 * With many rows the ring keeps one slice per row (a full coloured circle) and the row list scrolls inside its box.
 * `share` is the part of the ring (0 when the row is not a count, for example hours). The ring has a text alternative; each row is a button when it opens a screen.
 */
export function DonutCard({ total, unit, alt, rows }: { total: number; unit: string; alt: string; rows: DonutRow[] }) {
  const sum = rows.reduce((s, r) => s + r.share, 0);
  const many = rows.length > 8;
  let at = 0;
  const stops = rows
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
          <strong title={total.toLocaleString('en-US')} style={{ fontSize: totalSize(shortTotal(total)) }}>
            {shortTotal(total)}
          </strong>
          <span>{unit}</span>
        </div>
      </div>
      <div className="donut-card__rows" data-many={many || undefined}>
        {rows.map((r) =>
          r.onOpen ? (
            <button key={r.label} type="button" className="donut-row" onClick={r.onOpen}>
              <span className="donut-row__dot" style={{ background: r.color }} aria-hidden="true" />
              <span className="donut-row__label">{r.label}</span>
              <strong>{r.value}</strong>
            </button>
          ) : (
            <div key={r.label} className="donut-row">
              <span className="donut-row__dot" style={{ background: r.color }} aria-hidden="true" />
              <span className="donut-row__label">{r.label}</span>
              <strong>{r.value}</strong>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
