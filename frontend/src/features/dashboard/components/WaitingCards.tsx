import { roleName } from '../sections';
import type { RoleCard, StatusColumn } from '../dashboard.types';

/** The status colours of the template (Draft, Released, In Progress). */
const STATUS_COLORS: Record<string, string> = { Draft: '#b88a00', Released: '#4e79c7', 'In Progress': '#289cc1' };

/** From 48 h a wait is overdue (BPA-74; the template's rule): "Oldest waiting <n> h" turns red. */
export const OVERDUE_HOURS = 48;

/**
 * The status tabs and the role cards of "Where is work waiting?" (docs/ui-prototype/03-Personas-all.html, section 3; BPA-128, shared with BPA-129's click-through). Left: Draft, Released and
 * In Progress with their counts; right: the cards of the selected status, each with the role name above the task (two lines, no " · "), the count and its unit, and "Oldest waiting <n> h",
 * red from 48 h. The user's own card carries a "You" chip, a blue border and `aria-current` (the rule that the own card's status is selected by default is built by us: ASSUMPTION, the
 * template only falls back to Draft). Every card is one button, with no icon inside it (U-D91), so Tab and Enter work as a click.
 */
export function WaitingCards({
  statuses,
  selected,
  persona,
  onSelect,
  onOpen,
}: {
  statuses: StatusColumn[];
  selected: string;
  persona: string;
  onSelect: (status: string) => void;
  onOpen: (role: RoleCard, status: string) => void;
}) {
  const column = statuses.find((s) => s.status === selected);
  return (
    <div className="waiting">
      <div role="tablist" aria-label="Work Pack status" className="waiting__tabs">
        {statuses.map((s) => (
          <button
            key={s.status}
            type="button"
            role="tab"
            aria-selected={s.status === selected}
            className="waiting__tab"
            onClick={() => onSelect(s.status)}
          >
            <span className="waiting__dot" style={{ background: STATUS_COLORS[s.status] }} aria-hidden="true" />
            <span>{s.status}</span>
            <strong>{s.count}</strong>
          </button>
        ))}
      </div>
      <div className="waiting__cards">
        {(column?.roles ?? []).map((r) => {
          const you = r.group === persona;
          const overdue = r.oldestWaitHours !== undefined && r.oldestWaitHours >= OVERDUE_HOURS;
          return (
            <button
              key={r.group}
              type="button"
              className={you ? 'role-card role-card--you' : 'role-card'}
              aria-current={you ? 'true' : undefined}
              onClick={() => onOpen(r, selected)}
            >
              <span className="role-card__who">
                <strong>{roleName(r.group)}</strong>
                {you ? <span className="pill pill--you">You</span> : null}
              </span>
              <span className="role-card__task">{r.task}</span>
              <span className="role-card__count">
                <strong>{r.count}</strong>
                <span>{r.unit}</span>
              </span>
              <span className={overdue ? 'role-card__wait role-card__wait--bad' : 'role-card__wait'}>
                {r.oldestWaitHours !== undefined ? `Oldest waiting ${r.oldestWaitHours} h` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
