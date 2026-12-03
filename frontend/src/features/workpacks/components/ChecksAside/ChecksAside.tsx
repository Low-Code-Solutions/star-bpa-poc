export type CheckItem = { label: string; state: 'pass' | 'fail' | 'warn'; detail: string };

const SPOKEN = { pass: 'Passed: ', fail: 'Not yet: ', warn: 'Warning: ' } as const;

/**
 * The "Checks" aside of the prototype's form screens (Create Work Pack, Schedule Work Pack; BPA-146): one item per check with a coloured dot (green pass, red not yet, amber warning) and a line of
 * detail. Display only: the screen's field checks and the save step decide (09 S14). The state is also in `data-state` and spoken for screen readers.
 */
export function ChecksAside({ checks }: { checks: CheckItem[] }) {
  return (
    <aside aria-label="Checks" className="create-checks">
      <h4 className="block__title">Checks</h4>
      <ul>
        {checks.map((c) => (
          <li key={c.label} data-state={c.state} className={`check check--${c.state}`}>
            <span className="check__dot" aria-hidden="true" />
            <div>
              <strong>{c.label}</strong>
              <div className="check__detail">
                <span className="visually-hidden">{SPOKEN[c.state]}</span>
                {c.detail}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
