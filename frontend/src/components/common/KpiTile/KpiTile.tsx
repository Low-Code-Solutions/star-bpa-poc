import { DemoChip } from '@/components/common/SectionPanel';

export type Tone = 'neutral' | 'good' | 'bad';

/**
 * The KPI tile of the dashboard sections (BPA-127; reused by BPA-133 and 136): a label with a colour dot, a large value and a sub-line. With `onOpen` the whole tile is one button that opens
 * the next screen (no icon inside it, U-D91); without it the tile is a plain group. A tile fed from WireMock carries the "Demo data" chip.
 */
export function KpiTile({
  label,
  value,
  sub,
  tone = 'neutral',
  dot,
  demo = false,
  onOpen,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
  dot?: string;
  demo?: boolean;
  onOpen?: () => void;
}) {
  const body = (
    <>
      <span className="kpi__label">
        {dot ? <span className="kpi__dot" style={{ background: dot }} aria-hidden="true" /> : null}
        {label}
      </span>
      <strong className="kpi__value">{value}</strong>
      {sub ? <span className={`kpi__sub kpi__sub--${tone}`}>{sub}</span> : null}
      {demo ? <DemoChip /> : null}
    </>
  );
  return onOpen ? (
    <button type="button" className="kpi kpi--button" onClick={onOpen}>
      {body}
    </button>
  ) : (
    <div role="group" aria-label={label} className="kpi">
      {body}
    </div>
  );
}
