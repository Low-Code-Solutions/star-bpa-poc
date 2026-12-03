import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toast } from './Toast';

// BPA-146 CP0, row I1: the hand-off banner of the prototype: role=status, green, a "×" with aria-label "Dismiss".
describe('BPA-146 Toast', () => {
  it('BPA146_theToastIsAStatusWithItsMessageAndADismissButton', async () => {
    const onDismiss = vi.fn();
    render(<Toast message="WP-001248 created as Draft. Next step: Time & Method Analyst." onDismiss={onDismiss} />);

    expect(screen.getByRole('status')).toHaveTextContent('WP-001248 created as Draft. Next step: Time & Method Analyst.');
    expect(screen.getByRole('status')).toHaveClass('toast');
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('BPA146_aToastWithNoMessageIsNotDrawn', () => {
    const { container } = render(<Toast message={null} onDismiss={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});
