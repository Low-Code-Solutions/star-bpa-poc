export type Share = { label: string; count: number };

const NOT_SET = 'Not set';

/** Count items by a text key. A missing or empty key is "Not set". With `order` the labels come in that order (a zero share is kept); without it, the biggest first, then by label. */
export function countBy<T>(items: T[], key: (item: T) => string | undefined, order?: string[]): Share[] {
  return valueBy(items, key, () => 1, order);
}

/** Sum a number by a text key, with the same ordering and "Not set" rules as {@link countBy}. */
export function valueBy<T>(
  items: T[],
  key: (item: T) => string | undefined,
  value: (item: T) => number,
  order?: string[],
): Share[] {
  const totals = new Map<string, number>(order ? order.map((l) => [l, 0]) : []);
  for (const item of items) {
    const label = key(item) || NOT_SET;
    totals.set(label, (totals.get(label) ?? 0) + value(item));
  }
  const shares = [...totals].map(([label, count]) => ({ label, count }));
  return order
    ? shares
    : shares.sort(
        (a, b) =>
          (label(a) === NOT_SET ? 1 : 0) - (label(b) === NOT_SET ? 1 : 0) || b.count - a.count || a.label.localeCompare(b.label),
      );
}

const label = (s: Share) => s.label;

/**
 * Direct Hire against Rental by a text key (BPA-118 PR 2: Manpower by Yard Supervisor or Department): biggest group first, then by label; the rows with no key are gathered under `unknown`, always last.
 */
export function splitBy<T extends { employeeType: string }>(
  items: T[],
  key: (item: T) => string | undefined,
  unknown: string,
): { label: string; directHire: number; rental: number }[] {
  const groups = new Map<string, { label: string; directHire: number; rental: number }>();
  for (const item of items) {
    const label = key(item) || unknown;
    const g = groups.get(label) ?? { label, directHire: 0, rental: 0 };
    if (item.employeeType === 'Rental') {
      g.rental += 1;
    } else {
      g.directHire += 1;
    }
    groups.set(label, g);
  }
  return [...groups.values()].sort(
    (a, b) =>
      (a.label === unknown ? 1 : 0) - (b.label === unknown ? 1 : 0) ||
      b.directHire + b.rental - (a.directHire + a.rental) ||
      a.label.localeCompare(b.label),
  );
}
