import type { ReactNode } from 'react';
import { Breadcrumb } from '../Breadcrumb';
import { Icon, type IconName } from '../Icon';

/**
 * The page header of the docs/ui-prototype templates (docs/ui-screen-map.md 11.3): the breadcrumb above (BPA-126; none on the Dashboard), a 52 px icon tile, the h1, a sub-title
 * and, at the right, the page's actions. "Data as of", the date range and Export come with the stories that need them.
 */
export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  meta,
}: {
  title: string;
  subtitle?: ReactNode;
  icon: IconName;
  actions?: ReactNode;
  /** the line under the sub-title ("Data as of 11-Dec-2026 17:22 · Week 47 open"), with a clock */
  meta?: ReactNode;
}) {
  return (
    <div className="page-header__wrap">
      <Breadcrumb />
      <div className="page-header">
        <span className="page-header__tile" aria-hidden="true">
          <Icon name={icon} size={26} strokeWidth={1.8} stroke="var(--accent-icon)" />
        </span>
        <div className="page-header__title">
          <h1>{title}</h1>
          {subtitle ? <div className="page-header__sub">{subtitle}</div> : null}
          {meta ? (
            <div className="page-header__meta">
              <Icon name="clock" size={14} />
              {meta}
            </div>
          ) : null}
        </div>
        {actions ? <div className="page-header__actions">{actions}</div> : null}
      </div>
    </div>
  );
}
