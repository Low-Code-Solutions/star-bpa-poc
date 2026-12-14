import { useEffect, useId, useRef, useState } from 'react';

/**
 * The "Projects" picker of the prototype list screens (docs/ui-prototype; BPA-146): the button "Projects: All (N)" / "Projects: n of N" / "Projects: None" with a ▾, and a popover with a
 * search box (Enter picks the first match), "Select all (N)", "Deselect all", "Done", a row per project (a checkbox and a name button that shows only that project) and a footer note.
 * A project is shown by its reference, plus the name, stage and health the caller knows (`info`, BPA-148; the stage and health only for Leadership, the one group that reads them). The state belongs to the caller.
 */
export type ProjectInfo = { name?: string; stage?: string; health?: string };

export function ProjectPicker({
  options,
  selected,
  onChange,
  info = {},
}: {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  info?: Record<string, ProjectInfo>;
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
  const label = (p: string) => (info[p]?.name && info[p]?.name !== p ? `${p} ${info[p]?.name}` : p);
  const shown = options.filter((o) => !q || label(o).toLowerCase().includes(q));
  const inProgress = options.filter((o) => info[o]?.stage === 'In Progress');
  const behind = options.filter((o) => info[o]?.health === 'Behind plan');
  const hasChips = options.some((o) => info[o]?.stage || info[o]?.health);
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
            className="project-picker__search project-picker__search--icon"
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
          {hasChips ? (
            <div className="project-picker__chips">
              <button type="button" className="project-picker__chip" onClick={() => onChange(options)}>
                All projects
              </button>
              <button type="button" className="project-picker__chip" onClick={() => onChange(inProgress)}>
                In Progress only
              </button>
              <button type="button" className="project-picker__chip" onClick={() => onChange(behind)}>
                Behind plan
              </button>
            </div>
          ) : null}
          <p className="project-picker__hint">Click a name to see only that project · tick boxes to compare several</p>
          <div className="project-picker__actions">
            <button type="button" className="project-picker__link" onClick={() => onChange(options)}>
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
              {`Select all (${options.length})`}
            </button>
            <button type="button" className="project-picker__link project-picker__link--danger" onClick={() => onChange([])}>
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
              Deselect all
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
                    <span className="project-picker__label">{label(p)}</span>
                    {info[p]?.stage ? <span className="project-picker__stage">{info[p]?.stage}</span> : null}
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="project-picker__foot">
            <span className="project-picker__note">{note}</span>
            <button type="button" className="project-picker__done" onClick={close}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
