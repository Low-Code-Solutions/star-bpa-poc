import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ToolPill } from './ToolPill';

// BPA-146 CP0: the tool pill of the prototype's Work Packs toolbar (Create Work Pack, Print Work Packs, Schedule, Worker assignments): a 40 px pill with an icon and a label,
// a link when it goes to a page and a button when it acts.
describe('BPA-146 ToolPill', () => {
  it('BPA146_aToolPillThatGoesToAPageIsALinkWithItsIconAndLabel', () => {
    render(
      <MemoryRouter>
        <ToolPill to="/workpacks/print" icon="print" label="Print Work Packs" />
      </MemoryRouter>,
    );
    const pill = screen.getByRole('link', { name: 'Print Work Packs' });
    expect(pill).toHaveClass('tool-pill');
    expect(pill).toHaveAttribute('href', '/workpacks/print');
    expect(pill.querySelector('svg')).not.toBeNull();
  });

  it('BPA146_aToolPillThatActsIsAButton', async () => {
    const onClick = vi.fn();
    render(<ToolPill onClick={onClick} icon="plus" label="Create Work Pack" />);
    await userEvent.click(screen.getByRole('button', { name: 'Create Work Pack' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Create Work Pack' })).toHaveClass('tool-pill');
  });
});
