/** The bar lists of the dashboard sections (BPA-127; BPA-136 extends them), drawn with CSS only, each with its text. */

export type Segment = { label: string; count: number; color: string };

/** One stacked share bar per project ("Work Pack status by project"): segments in the status colours, the percentage shown from 9 %, a tooltip "<status>: <n> (<x>%)", the total at the right. */
export function StackedShareBars({
  rows,
  onOpen,
}: {
  rows: { name: string; total: number; segments: Segment[] }[];
  onOpen: (name: string) => void;
}) {
  return (
    <div className="stacked-bars">
      {rows.map((r) => (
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
    </div>
  );
}

export type PhaseBar = {
  label: string;
  estimated: number;
  earned: number;
  actual: number;
  estimatedText: string;
  earnedText: string;
  actualText: string;
  difference: string;
  over: boolean;
};

/** One row per phase with three bars (Estimated, Earned (locked), Actual (approved)), "<n> h earned" and the difference, red when the actual is over the earned. */
export function PhaseBars({ rows }: { rows: PhaseBar[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.estimated, r.actual, r.earned]));
  const width = (v: number) => `${Math.max(1, Math.round((v / max) * 100))}%`;
  return (
    <div className="phase-bars">
      <div className="phase-bars__legend">
        <span>
          <i style={{ background: '#d0d5dd' }} aria-hidden="true" />
          Estimated
        </span>
        <span>
          <i style={{ background: '#289cc1' }} aria-hidden="true" />
          Earned (locked)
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
            <span title={`Earned ${r.earnedText}`} style={{ width: width(r.earned), background: '#289cc1' }} />
            <span title={`Actual ${r.actualText}`} style={{ width: width(r.actual), background: '#1d2939' }} />
          </span>
          <span className="phase-row__text">
            <span>{`${r.earnedText} earned`}</span>
            <span className={r.over ? 'phase-row__diff phase-row__diff--over' : 'phase-row__diff'}>{r.difference}</span>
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
