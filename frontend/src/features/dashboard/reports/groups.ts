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
