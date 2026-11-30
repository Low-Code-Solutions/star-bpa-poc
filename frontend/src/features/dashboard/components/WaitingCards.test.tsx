import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import type { StatusColumn } from '../dashboard.types';
import { OVERDUE_HOURS, WaitingCards } from './WaitingCards';

// BPA-128: the status tabs and the role cards, on their own (the scenarios are in tests/integration/Waiting.test.tsx). Cards are one button each with no icon (BPA-129, U-D91).
const STATUSES: StatusColumn[] = [
  {
    status: 'Draft',
    count: 2,
    roles: [{ group: 'time-method-analyst', task: 'Confirm Work Pack', count: 2, unit: 'Work Packs', oldestWaitHours: 20 }],
  },
  {
    status: 'In Progress',
    count: 5,
    roles: [
      { group: 'timekeeper', task: 'Validate hours', count: 4, unit: 'Time sheets', oldestWaitHours: 48 },
      { group: 'project-manager', task: 'Approve the week’s progress', count: 0, unit: 'Weeks' },
    ],
  },
];

describe('WaitingCards', () => {
  afterEach(cleanup);

  it('showsTheTabsWithTheirCountsAndTheCardsOfTheSelectedStatusOnly', () => {
    render(<WaitingCards statuses={STATUSES} selected="In Progress" persona="" onSelect={() => {}} onOpen={() => {}} />);

    expect(screen.getByRole('tab', { name: /In Progress/, selected: true })).toHaveTextContent('5');
    expect(screen.getByRole('tab', { name: /Draft/, selected: false })).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /Timekeeper.*Validate hours/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm Work Pack/ })).not.toBeInTheDocument();
  });

  it('marksOnlyTheOwnCardAndGivesItTheAccessibleCurrentState', () => {
    render(
      <WaitingCards statuses={STATUSES} selected="In Progress" persona="timekeeper" onSelect={() => {}} onOpen={() => {}} />,
    );

    const own = screen.getByRole('button', { name: /Timekeeper.*Validate hours/ });
    expect(own).toHaveAttribute('aria-current', 'true');
    expect(within(own).getByText('You')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Project Manager/ })).not.toHaveAttribute('aria-current');
  });

  it('turnsTheWaitRedFromTheOverdueLimit', () => {
    expect(OVERDUE_HOURS).toBe(48);
    render(<WaitingCards statuses={STATUSES} selected="In Progress" persona="" onSelect={() => {}} onOpen={() => {}} />);

    expect(screen.getByText('Oldest waiting 48 h')).toHaveClass('role-card__wait--bad');
  });

  it('showsAZeroWithItsUnitAndNoWaitTextWhenNothingWaits', () => {
    render(<WaitingCards statuses={STATUSES} selected="In Progress" persona="" onSelect={() => {}} onOpen={() => {}} />);

    const none = screen.getByRole('button', { name: /Project Manager/ });
    expect(within(none).getByText('0')).toBeInTheDocument();
    expect(within(none).getByText('Weeks')).toBeInTheDocument();
    expect(none.textContent).not.toContain('Oldest waiting');
  });

  it('hasNoIconInsideACardAndOpensOnEnter', async () => {
    const onOpen = vi.fn();
    render(<WaitingCards statuses={STATUSES} selected="In Progress" persona="" onSelect={() => {}} onOpen={onOpen} />);

    const card = screen.getByRole('button', { name: /Timekeeper.*Validate hours/ });
    expect(card.querySelector('svg')).toBeNull();
    card.focus();
    await userEvent.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ group: 'timekeeper' }), 'In Progress');
  });

  it('asksToSelectAnotherStatus', async () => {
    const onSelect = vi.fn();
    render(<WaitingCards statuses={STATUSES} selected="In Progress" persona="" onSelect={onSelect} onOpen={() => {}} />);

    await userEvent.click(screen.getByRole('tab', { name: /Draft/ }));
    expect(onSelect).toHaveBeenCalledWith('Draft');
  });
});
