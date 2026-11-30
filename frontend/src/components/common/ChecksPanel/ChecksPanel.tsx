import { Icon } from '@/components/common/Icon';

export type Check = { label: string; detail: string; ok: boolean };

/**
 * The template's "Checks" aside (docs/ui-prototype/03-Personas-all.html, the form screens' right column): a grey section, a white card, and per check a round mark
 * (green ✓ when it passes, red ✕ when it fails), the label in bold and its detail under it. First user: the print preview (BPA-134).
 */
export function ChecksPanel({ checks }: { checks: Check[] }) {
  return (
    <aside aria-label="Checks" className="checks">
      <h2 className="checks__title">
        <span className="checks__tile" aria-hidden="true">
          <Icon name="tasks" size={20} strokeWidth={1.8} />
        </span>
        Checks
      </h2>
      <div className="checks__card">
        {checks.length === 0 ? <span className="checks__none">No automatic checks for this step.</span> : null}
        {checks.map((c) => (
          <div key={c.label} className="checks__row">
            <span className={c.ok ? 'checks__dot checks__dot--ok' : 'checks__dot checks__dot--fail'} aria-hidden="true">
              {c.ok ? '✓' : '✕'}
            </span>
            <span className="checks__text">
              <span className="checks__label">{c.label}</span>
              <br />
              <span className="checks__detail">{c.detail}</span>
            </span>
            <span className="visually-hidden">{c.ok ? 'passed' : 'failed'}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}
