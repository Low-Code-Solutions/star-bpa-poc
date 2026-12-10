import { useState } from 'react';
import { PAGE_SIZE, Pager } from '@/components/common/Pager';

/** The bar lists of the dashboard sections (BPA-127; BPA-136 extends them), drawn with CSS only, each with its text. */

export type Segment = { label: string; count: number; color: string };

/** One stacked share bar per project ("Work Pack status by project"), ten projects a page (BPA-148): segments in the status colours, the percentage shown from 9 %, a tooltip "<status>: <n> (<x>%)", the total at the right. */
export function StackedShareBars({
  rows,
  onOpen,
}: {
  rows: { name: string; total: number; segments: Segment[] }[];
  onOpen: (name: string) => void;
}) {
  const [page, setPage] = useState(0);
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  return (
    <div className="stacked-bars">
      {shown.map((r) => (
        <button
          key={r.name}
          type="button"
          className="stacked-bar"
          aria-label={`Open Work Packs for ${r.name}`}
          onClick={() => onOpen(r.name)}
        >
          <span className="stacked-bar__head">
            <span>{r.name}</span>
            <span>{r.total}</span>
          </span>
          <span className="stacked-bar__track">
            {r.segments.map((s) => {
              const pct = r.total ? Math.round((s.count / r.total) * 100) : 0;
              return (
                <span
                  key={s.label}
                  className="stacked-bar__seg"
                  style={{ width: `${r.total ? (s.count / r.total) * 100 : 0}%`, background: s.color }}
                  title={`${s.label}: ${s.count} (${pct}%)`}
                >
                  {pct >= 9 ? `${pct}%` : ''}
                </span>
              );
            })}
          </span>
        </button>
      ))}
      <Pager page={at} total={rows.length} onChange={setPage} />
    </div>
  );
}

export type PhaseBar = {
  label: string;
  estimated: number;
  actual: number;
  estimatedText: string;
  actualText: string;
};

/** One row per phase with two bars (Estimated, Actual (approved)) and the actual hours. No Earned bar: no source splits the earned hours by phase (BPA-140). */
export function PhaseBars({ rows }: { rows: PhaseBar[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.estimated, r.actual]));
  const width = (v: number) => `${Math.max(1, Math.round((v / max) * 100))}%`;
  return (
    <div className="phase-bars">
      <div className="phase-bars__legend">
        <span>
          <i style={{ background: '#d0d5dd' }} aria-hidden="true" />
          Estimated
        </span>
        <span>
          <i style={{ background: '#1d2939' }} aria-hidden="true" />
          Actual (approved)
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="phase-row">
          <strong>{r.label}</strong>
          <span className="phase-row__bars">
            <span title={`Estimated ${r.estimatedText}`} style={{ width: width(r.estimated), background: '#d0d5dd' }} />
            <span title={`Actual ${r.actualText}`} style={{ width: width(r.actual), background: '#1d2939' }} />
          </span>
          <span className="phase-row__text">
            <span>{`${r.actualText} actual`}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The butterfly list by Position: Direct Hire to the left, Rental to the right, the counts at the ends. */
export function ButterflyList({ rows }: { rows: { label: string; left: number; right: number }[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.left, r.right]));
  return (
    <div className="butterfly">
      <div className="butterfly__head">
        <span>Direct Hire</span>
        <span>Position</span>
        <span>Rental</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="butterfly__row">
          <span className="butterfly__side butterfly__side--left">
            <span>{r.left}</span>
            <span className="butterfly__bar" style={{ width: `${Math.round((r.left / max) * 100)}%`, background: '#289cc1' }} />
          </span>
          <strong>{r.label}</strong>
          <span className="butterfly__side">
            <span className="butterfly__bar" style={{ width: `${Math.round((r.right / max) * 100)}%`, background: '#b88a00' }} />
            <span>{r.right}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
