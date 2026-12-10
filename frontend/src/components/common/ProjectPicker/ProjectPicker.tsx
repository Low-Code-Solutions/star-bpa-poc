import { useEffect, useId, useRef, useState } from 'react';

/**
 * The "Projects" picker of the prototype list screens (docs/ui-prototype; BPA-146): the button "Projects: All (N)" / "Projects: n of N" / "Projects: None" with a ▾, and a popover with a
 * search box (Enter picks the first match), "Select all (N)", "Deselect all", "Done", a row per project (a checkbox and a name button that shows only that project) and a footer note.
 * Project names and stages are not in any read of the portal, so a project is shown by its reference (a proposed read, plan BPA-146). The state belongs to the caller.
 */
export function ProjectPicker({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const id = useId();
  const root = useRef<HTMLDivElement>(null);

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

  const all = options.length > 0 && selected.length === options.length;
  const summary = all ? `All (${options.length})` : selected.length === 0 ? 'None' : `${selected.length} of ${options.length}`;
  const q = query.trim().toLowerCase();
  const shown = options.filter((o) => !q || o.toLowerCase().includes(q));
  const note = all
    ? `${options.length} projects · all selected`
    : selected.length === 0
      ? 'none selected · select at least one project'
      : `${selected.length} selected`;
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const toggle = (p: string) =>
    onChange(selected.includes(p) ? selected.filter((s) => s !== p) : options.filter((o) => o === p || selected.includes(o)));

  return (
    <div ref={root} className="project-picker">
      <button
        type="button"
        className="project-picker__button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {`Projects: ${summary} ▾`}
      </button>
      {open ? (
        <div role="dialog" aria-label="Projects" id={id} className="project-picker__panel">
          <input
            type="search"
            className="project-picker__search"
            aria-label="Search projects"
            placeholder="Type a project, press Enter"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (shown.length > 0) {
                  onChange([shown[0]]);
                  close();
                }
              }
            }}
          />
          <div className="project-picker__actions">
            <button type="button" className="project-picker__link" onClick={() => onChange(options)}>
              {`Select all (${options.length})`}
            </button>
            <button type="button" className="project-picker__link" onClick={() => onChange([])}>
              Deselect all
            </button>
            <button type="button" className="project-picker__link" onClick={close}>
              Done
            </button>
          </div>
          {shown.length === 0 ? (
            <p className="project-picker__none">No project matches</p>
          ) : (
            <div className="project-picker__list">
              {shown.map((p) => (
                <div key={p} className="project-picker__row">
                  <input
                    type="checkbox"
                    aria-label={`Add ${p} to the selection`}
                    checked={selected.includes(p)}
                    onChange={() => toggle(p)}
                  />
                  <button
                    type="button"
                    className="project-picker__name"
                    title="Show only this project"
                    onClick={() => onChange([p])}
                  >
                    {p}
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="project-picker__note">{note}</div>
        </div>
      ) : null}
    </div>
  );
}
