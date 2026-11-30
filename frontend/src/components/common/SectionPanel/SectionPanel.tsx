import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/common/Icon';

/** The "Demo data" chip: drawn on every widget whose figure comes from WireMock and not from the backend (BPA-127, decision of Ahsan, 30 Nov 2026). */
export function DemoChip() {
  return <span className="demo-chip">Demo data</span>;
}

/**
 * The frame of a dashboard section (docs/ui-prototype/03-Personas-all.html; BPA-127, reused by BPA-128, 130 and 136): a grey block, a heading with a 36 px icon tile in sentence case,
 * a muted sub-line, a slot at the right (the section filter pill of BPA-130) and the "Demo data" chip when the whole section is fed from WireMock. The region is named by its heading.
 */
export function SectionPanel({
  id,
  title,
  subtitle,
  icon,
  demo = false,
  actions,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  icon: IconName;
  demo?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="section-panel">
      <div className="section-panel__head">
        <div className="section-panel__titles">
          <h2 id={id} className="section-panel__title">
            <span className="section-panel__tile" aria-hidden="true">
              <Icon name={icon} size={20} strokeWidth={1.8} />
            </span>
            {title}
          </h2>
          {demo ? <DemoChip /> : null}
          {subtitle ? <p className="section-panel__sub">{subtitle}</p> : null}
        </div>
        {actions ? <div className="section-panel__actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
