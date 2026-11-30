import { Link } from 'react-router';
import { useTrailState, type TrailItem } from '@/features/navigation/TrailContext';

/**
 * The breadcrumb of the templates (docs/ui-screen-map.md 11; 03-Personas-all.html): "Dashboard › <page> › <what is open>". Nothing on the Dashboard. The last item is the current
 * one (not a link). The item before an open task is a link that closes the task (the page that opened it registered how), so "Time sheets" returns to the list.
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
  return (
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
  );
}
