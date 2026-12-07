/** A row of buttons that switch the view of one widget (the prototype's "View by" and "Group by" switches): role tablist, the chosen one aria-selected. */
export function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="seg-tabs">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="tab"
          aria-selected={o === value}
          className="seg-tabs__tab"
          onClick={() => onChange(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
