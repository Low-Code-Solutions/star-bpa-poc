import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/common/Icon';

/**
 * The frame of a dashboard section (docs/ui-prototype/03-Personas-all.html; BPA-127, reused by BPA-128, 130 and 136): a grey block, a heading with a 36 px icon tile in sentence case,
 * a muted sub-line and a slot at the right (the section filter pill of BPA-130). The region is named by its heading. No widget shows a "Demo data" chip (decision of Ahsan, 3 Dec 2026, BPA-144).
 */
export function SectionPanel({
  id,
  title,
  subtitle,
  count,
  note,
  icon,
  actions,
  headless = false,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  /** BPA-148: a grey count badge after the title (Needs attention: the items that need attention). Hidden from the region name. */
  count?: number;
  /** BPA-148: a green line under the title (Needs attention: the business value). */
  note?: ReactNode;
  icon: IconName;
  actions?: ReactNode;
  /** BPA-146: the section sits under a page header of the same name (Manpower, Time sheets): no second heading is drawn. The heading stays in the page, visually hidden, so the region keeps its name. */
  headless?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="section-panel">
      <div className="section-panel__head">
        <div className="section-panel__titles">
          <h2 id={id} className={headless ? 'section-panel__title visually-hidden' : 'section-panel__title'}>
            {headless ? null : (
              <span className="section-panel__tile" aria-hidden="true">
                <Icon name={icon} size={20} strokeWidth={1.8} />
              </span>
            )}
            {title}
            {count !== undefined && !headless ? (
              <span className="section-panel__count" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </h2>
          {note && !headless ? <p className="section-panel__note">{note}</p> : null}
          {subtitle && !headless ? <p className="section-panel__sub">{subtitle}</p> : null}
        </div>
        {actions ? <div className="section-panel__actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
