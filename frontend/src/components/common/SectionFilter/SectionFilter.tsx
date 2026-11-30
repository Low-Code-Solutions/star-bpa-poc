import { useEffect, useId, useRef, useState } from 'react';

export type FilterValue = { value: string; count: string };
export type FilterGroupDef = { key: string; label: string; values: FilterValue[]; alwaysOpen?: boolean };
/** The selected values of each group of one section. */
export type Selection = Record<string, string[]>;

/** A group gets a search box when it has more than this many values (the Leadership template's rule). */
const SEARCH_OVER = 8;
/** A group is open when it has this many values or fewer, when it is marked `alwaysOpen` (Yard Supervisor), or when it has a selection (the templates' rule). */
const OPEN_UP_TO = 6;

/** The number of selected values in a section: the "n" of "Filter (n)". */
export const selectedCount = (selected: Selection) => Object.values(selected).reduce((sum, v) => sum + v.length, 0);

/**
 * The section filter pill and its panel (docs/ui-prototype/02-Leadership-dashboard.html and 03-Personas-all.html; BPA-130; reused by BPA-136). The pill reads "Filter" or "Filter (n)"; it opens
 * a non-modal dialog "Section filters" (a dropdown on a desktop, a bottom sheet on a phone) with the groups of that section only: a header button (label, "All" or "n selected", an arrow), a
 * search box when the group has more than 8 values, "Select all (n)" and a row per value (a checkbox, the value and its count). "Clear" empties the section's groups, "Done" closes.
 * Keyboard: Enter or Space opens the pill, Esc closes and returns focus to it, Tab walks the groups and checkboxes, Space toggles a value. The state belongs to the caller (client-side only).
 */
export function SectionFilter({
  groups,
  selected,
  onToggle,
  onSelectAll,
  onClear,
}: {
  groups: FilterGroupDef[];
  selected: Selection;
  onToggle: (groupKey: string, value: string) => void;
  onSelectAll: (groupKey: string, values: string[]) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [queries, setQueries] = useState<Record<string, string>>({});
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const n = selectedCount(selected);

  // A click outside closes the panel.
  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  // On opening, focus moves to the first group header (plan section 6).
  useEffect(() => {
    if (open) {
      root.current?.querySelector<HTMLElement>('.sf__group-head')?.focus();
    }
  }, [open]);

  const close = () => {
    setOpen(false);
    pill.current?.focus();
  };

  return (
    <div
      ref={root}
      className="sf"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={pill}
        type="button"
        className={n > 0 ? 'sf__pill sf__pill--on' : 'sf__pill'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {n > 0 ? `Filter (${n})` : 'Filter'}
      </button>
      {open ? (
        <div role="dialog" aria-label="Section filters" id={id} className="sf__panel">
          <div className="sf__sheet-head">
            <strong>Filters</strong>
            <button type="button" className="sf__done" onClick={close}>
              Done
            </button>
          </div>
          {groups.map((g) => {
            const chosen = selected[g.key] ?? [];
            const isOpen = opened[g.key] ?? (g.alwaysOpen === true || g.values.length <= OPEN_UP_TO || chosen.length > 0);
            const q = (queries[g.key] ?? '').trim().toLowerCase();
            const shown = g.values.filter((v) => !q || v.value.toLowerCase().includes(q));
            return (
              <div key={g.key} role="group" aria-label={g.label} className="sf__group">
                <button
                  type="button"
                  className={isOpen ? 'sf__group-head sf__group-head--open' : 'sf__group-head'}
                  aria-expanded={isOpen}
                  onClick={() => setOpened((o) => ({ ...o, [g.key]: !isOpen }))}
                >
                  <span className="sf__group-label">{g.label}</span>
                  <span className={chosen.length > 0 ? 'sf__group-sel sf__group-sel--on' : 'sf__group-sel'}>
                    {chosen.length > 0 ? `${chosen.length} selected` : 'All'}
                  </span>
                  <span aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
                </button>
                {isOpen ? (
                  <div className="sf__group-body">
                    {g.values.length > SEARCH_OVER ? (
                      <input
                        type="search"
                        className="sf__search"
                        aria-label={`Search ${g.label}`}
                        placeholder={`Search ${g.label}`}
                        value={queries[g.key] ?? ''}
                        onChange={(e) => setQueries((s) => ({ ...s, [g.key]: e.target.value }))}
                      />
                    ) : null}
                    <button
                      type="button"
                      className="sf__all"
                      onClick={() =>
                        onSelectAll(
                          g.key,
                          g.values.map((v) => v.value),
                        )
                      }
                    >
                      {`Select all (${g.values.length})`}
                    </button>
                    {shown.map((v) => (
                      <label key={v.value} className="sf__row">
                        <input type="checkbox" checked={chosen.includes(v.value)} onChange={() => onToggle(g.key, v.value)} />{' '}
                        <span className="sf__value">{v.value}</span> <span className="sf__count">{v.count}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
          <div className="sf__foot">
            <button type="button" className="sf__clear" onClick={onClear}>
              Clear
            </button>
            <button type="button" className="sf__done sf__done--foot" onClick={close}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
