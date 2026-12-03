import { Link } from 'react-router';
import { Icon } from '@/components/common/Icon';
import { useTrailState, type TrailItem } from '@/features/navigation/TrailContext';

/**
 * The breadcrumb of the templates (docs/ui-screen-map.md 11; 03-Personas-all.html): "Dashboard › <page> › <what is open>". Nothing on the Dashboard. The last item is the current
 * one (not a link). The item before an open task is a link that closes the task (the page that opened it registered how), so "Time sheets" returns to the list.
 * BPA-146 (Ahsan, 4 Dec 2026): above the trail, a back chevron ("Back to <parent>") on every page that is below a top-level page, that is when the trail has at least three items; it goes where the
 * item before the current one goes (and closes an open task the same way). Top-level pages and the Dashboard have none.
 */
export function Breadcrumb() {
  const { base, tail, backRef } = useTrailState();
  const hasTail = tail !== null;
  // A task opened on a page with no trail of its own (the Dashboard's task list) came from My tasks.
  const middle: TrailItem[] = base.length === 0 && hasTail ? [{ label: 'My tasks', to: '/tasks' }] : base;
  if (middle.length === 0 && !hasTail) {
    return null;
  }
  const items: TrailItem[] = [{ label: 'Dashboard', to: '/' }, ...middle, ...(tail !== null ? [{ label: tail }] : [])];
  const parent = items.length >= 3 ? items[items.length - 2] : undefined;
  return (
    <>
      {parent?.to ? (
        <Link
          to={parent.to}
          className="breadcrumb__back"
          aria-label={`Back to ${parent.label}`}
          title="Back"
          onClick={(event) => {
            if (hasTail && backRef.current) {
              event.preventDefault();
              backRef.current();
            }
          }}
        >
          <Icon name="chevronLeft" size={20} strokeWidth={2} />
        </Link>
      ) : null}
      <nav aria-label="Breadcrumb" className="breadcrumb">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          const beforeTail = hasTail && i === items.length - 2;
          return (
            <span key={`${i}-${item.label}`} className="breadcrumb__part">
              {i > 0 ? (
                <span aria-hidden="true" className="breadcrumb__sep">
                  ›
                </span>
              ) : null}
              {last ? (
                <span aria-current="page" className="breadcrumb__current">
                  {item.label}
                </span>
              ) : item.to ? (
                <Link
                  to={item.to}
                  className="breadcrumb__link"
                  onClick={(event) => {
                    if (beforeTail && backRef.current) {
                      event.preventDefault();
                      backRef.current();
                    }
                  }}
                >
                  {item.label}
                </Link>
              ) : (
                <span>{item.label}</span>
              )}
            </span>
          );
        })}
      </nav>
    </>
  );
}
