export type HeatCell = { count: number; level: 0 | 1 | 2 | 3 | 4 };
export type HeatRow = { key: string; label: string; sub?: string; cells: HeatCell[] };

/** A table whose cells are shaded by their count (the prototype's heat tables): level 0 is an empty cell, 4 the darkest. Every cell is text, so the colour is never the only signal. */
export function HeatTable({
  label,
  first,
  columns,
  rows,
  empty,
  onCell,
}: {
  label: string;
  first: string;
  columns: string[];
  rows: HeatRow[];
  empty: string;
  /** With this, a cell that holds a count is a button that calls it with the row and the column (the prototype opens the tasks behind a cell). */
  onCell?: (row: HeatRow, column: string) => void;
}) {
  if (rows.length === 0) {
    return <p className="section-panel__sub">{empty}</p>;
  }
  return (
    <div className="heat-wrap">
      <table className="heat" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">{first}</th>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="heat__label">
                <strong>{r.label}</strong>
                {r.sub ? (
                  <>
                    {' '}
                    <span>{r.sub}</span>
                  </>
                ) : null}
              </td>
              {r.cells.map((c, i) => (
                <td key={columns[i]} className={`heat__cell heat__cell--${c.level}`}>
                  {c.count > 0 && onCell ? (
                    <button
                      type="button"
                      className="heat__btn"
                      aria-label={`${r.label}, ${columns[i]}: ${c.count} tasks`}
                      onClick={() => onCell(r, columns[i])}
                    >
                      {c.count}
                    </button>
                  ) : c.count > 0 ? (
                    c.count
                  ) : (
                    ''
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
