import { Icon } from '@/components/common/Icon';
export type CheckItem = { label: string; state: 'pass' | 'fail' | 'warn'; detail: string };

const SPOKEN = { pass: 'Passed: ', fail: 'Not yet: ', warn: 'Warning: ' } as const;

/**
 * The "Checks" aside of the prototype's form screens (Create Work Pack, Schedule Work Pack; BPA-146): one item per check with a coloured dot (green pass, red not yet, amber warning) and a line of
 * detail. Display only: the screen's field checks and the save step decide (09 S14). The state is also in `data-state` and spoken for screen readers.
 */
export function ChecksAside({ checks, empty }: { checks: CheckItem[]; empty?: string }) {
  return (
    <aside aria-label="Checks" className="checks">
      <h2 className="checks__title">
        <span className="checks__tile" aria-hidden="true">
          <Icon name="tasks" size={20} strokeWidth={1.8} />
        </span>
        Checks
      </h2>
      <ul className="checks__card checks__list">
        {checks.length === 0 && empty ? <li className="checks__empty">{empty}</li> : null}
        {checks.map((c) => (
          <li key={c.label} data-state={c.state} className={`check check--${c.state} checks__row`}>
            <span
              className={`checks__dot checks__dot--${c.state === 'pass' ? 'ok' : c.state === 'warn' ? 'warn' : 'fail'}`}
              aria-hidden="true"
            >
              {c.state === 'pass' ? '✓' : c.state === 'warn' ? '!' : '✕'}
            </span>
            <div className="checks__text">
              <strong className="checks__label">{c.label}</strong>
              <span className="checks__detail check__detail">
                <span className="visually-hidden">{SPOKEN[c.state]}</span>
                {c.detail}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
