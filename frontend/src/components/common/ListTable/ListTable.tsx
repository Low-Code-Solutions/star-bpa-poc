import type { ReactNode } from 'react';

/** `action` is the row's action (the template's "View"), drawn in the last column; a row with none leaves it empty. */
export type ListRow = { key: string; cells: ReactNode[]; action?: ReactNode };

/**
 * The list table of the templates (docs/ui-screen-map.md 11; the `.tbox` box with a sticky header on #F9FAFB). BPA-126: the module pages (Time sheets, Schedule, Manpower,
 * Man-hours) show their columns and rows; a list with no row shows the template's empty text. The last column holds the row action and has a hidden header.
 */
export function ListTable({ label, columns, rows, empty }: { label: string; columns: string[]; rows: ListRow[]; empty: string }) {
  return (
    <div className="tbox">
      <table aria-label={label} className="list-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
            <th>
              <span className="visually-hidden">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + 1}>{empty}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key}>
                {row.cells.map((cell, i) => (
                  <td key={i}>{cell}</td>
                ))}
                <td>{row.action}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
