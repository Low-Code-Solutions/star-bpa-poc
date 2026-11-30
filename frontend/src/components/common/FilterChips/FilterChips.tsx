export type FilterChip = { key: string; label: string };

/**
 * The filter chips of the templates (docs/ui-prototype/03-Personas-all.html: a row under the filters; BPA-129, reused by BPA-130's section filters): one chip per active filter, written
 * "<filter>: <value>" with a "×", each a button named "Remove filter <label>", and "Clear all" at the end. Nothing is drawn while no filter is set.
 */
export function FilterChips({
  chips,
  onRemove,
  onClear,
}: {
  chips: FilterChip[];
  onRemove: (key: string) => void;
  onClear: () => void;
}) {
  if (chips.length === 0) {
    return null;
  }
  return (
    <div className="filter-chips">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          className="filter-chip"
          aria-label={`Remove filter ${c.label}`}
          onClick={() => onRemove(c.key)}
        >
          {c.label} ×
        </button>
      ))}
      <button type="button" className="filter-chips__clear" onClick={onClear}>
        Clear all
      </button>
    </div>
  );
}
