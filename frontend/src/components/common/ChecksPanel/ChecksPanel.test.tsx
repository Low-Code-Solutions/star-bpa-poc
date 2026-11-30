import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@tests/test-utils';
import { ChecksPanel } from './ChecksPanel';

// BPA-134: the template's Checks panel (docs/ui-prototype/03-Personas-all.html, the form screens' right column).
describe('ChecksPanel', () => {
  afterEach(cleanup);

  it('draws a passing check with a green tick and its detail, and a failing one with a red cross', () => {
    render(
      <ChecksPanel
        checks={[
          { label: 'Scheduled', ok: true, detail: 'Print available' },
          { label: 'Assignment files', ok: false, detail: 'Not open' },
        ]}
      />,
    );

    const panel = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(panel).getByRole('heading', { name: 'Checks' })).toBeInTheDocument();
    expect(within(panel).getByText('✓')).toHaveClass('checks__dot--ok');
    expect(within(panel).getByText('✕')).toHaveClass('checks__dot--fail');
    expect(within(panel).getByText('Print available')).toBeInTheDocument();
    expect(within(panel).getByText('passed')).toBeInTheDocument();
    expect(within(panel).getByText('failed')).toBeInTheDocument();
  });

  it('says so when there are no checks', () => {
    render(<ChecksPanel checks={[]} />);

    expect(screen.getByText('No automatic checks for this step.')).toBeInTheDocument();
  });
});
