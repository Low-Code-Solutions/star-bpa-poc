/** CSV for the Leadership export (BPA-118 checkpoint 6; docs/ui-prototype/02-Leadership-dashboard.html). A cell with a comma, a quote or a line break is quoted and quotes are doubled; the file starts with a byte-order mark so Excel reads it as UTF-8. */
export function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(head: string[], rows: (string | number)[][]): string {
  return '\uFEFF' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}
