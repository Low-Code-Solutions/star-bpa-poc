import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusPill } from './StatusPill';

// BPA-146 CP0, row A19: a Work Pack status is coloured bold text (docs/ui-prototype: Draft #B54708, Released #1B7A99, In Progress #1F4E79, Completed #1F6B42; Open #1F6B42; Closed, Locked #475467).
describe('BPA-146 StatusPill', () => {
  it.each([
    ['Draft', 'status-pill--draft'],
    ['Released', 'status-pill--released'],
    ['In Progress', 'status-pill--in-progress'],
    ['Completed', 'status-pill--completed'],
    ['Open', 'status-pill--open'],
    ['Closed', 'status-pill--closed'],
    ['Locked', 'status-pill--locked'],
  ])('BPA146_statusPillColoursTheText_%s', (status, cls) => {
    render(<StatusPill status={status} />);
    expect(screen.getByText(status)).toHaveClass('status-pill', cls);
  });

  it('BPA146_anUnknownStatusIsShownAsItIsInTheDefaultColour', () => {
    render(<StatusPill status="Assigning" />);
    expect(screen.getByText('Assigning')).toHaveClass('status-pill', 'status-pill--other');
  });

  it('BPA146_noStatusShowsADash', () => {
    render(<StatusPill status={undefined} />);
    expect(screen.getByText('–')).toBeInTheDocument();
  });
});
