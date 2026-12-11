import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { showDate } from '@/utils/dates';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The clock of the "Data as of" line, in Asia/Riyadh (09 S9): "11-Dec-2026 17:22". */
export function dataAsOf(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Riyadh',
      day: '2-digit',
      month: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day}-${MONTHS[Number(parts.month) - 1]}-${parts.year} ${parts.hour}:${parts.minute}`;
}

/**
 * The date range pill of the prototype's list headers (docs/ui-prototype/10-Persona-PPC-tma.html): a calendar, "13-Nov-2026 – 19-Nov-2026", and a popover with From and To. `range` is null while
 * nobody has changed it: the pill then shows the open week (`fallback`) and the list is not narrowed by it.
 */
export function RangePill({
  range,
  fallback,
  onChange,
}: {
  range: { from: string; to: string } | null;
  fallback?: { from: string; to: string };
  onChange: (range: { from: string; to: string } | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);
  const shown = range ?? fallback;
  const from = shown?.from ?? '';
  const to = shown?.to ?? '';
  const error = from && to && from > to ? 'From date must not be after To date' : '';
  return (
    <div className="range-pill" ref={root}>
      <button
        type="button"
        className="range-pill__button"
        aria-expanded={open}
        aria-label="Date range"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="calendar" size={18} />
        {shown ? `${showDate(from)} – ${showDate(to)}` : 'Date range'}
      </button>
      {open ? (
        <div role="dialog" aria-label="Date range" className="range-pill__panel">
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => e.target.value && onChange({ from: e.target.value, to: to || e.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              onChange={(e) => e.target.value && onChange({ from: from || e.target.value, to: e.target.value })}
            />
          </label>
          {error ? <p role="alert">{error}</p> : null}
          <button type="button" className="button" onClick={() => onChange(null)}>
            Open week
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The square download button at the right of the header (the prototype's export): it hands the page's rows to the browser as a file. */
export function ExportButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="export-button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon name="download" size={20} />
    </button>
  );
}
