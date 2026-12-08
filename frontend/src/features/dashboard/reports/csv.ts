/** CSV for the Leadership export (BPA-118 checkpoint 6; docs/ui-prototype/02-Leadership-dashboard.html). A cell with a comma, a quote or a line break is quoted and quotes are doubled; the file starts with a byte-order mark so Excel reads it as UTF-8. */
const BOM = '﻿';

export function csvCell(value: string | number): string {
  let text = String(value);
  // a text cell that starts with = + - @ (or a tab or a return) would run as a formula in Excel: a leading quote makes it plain text. A number, or a string that is only a number, is left as it is (a negative figure is not text).
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(head: string[], rows: (string | number)[][]): string {
  return BOM + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}
