import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { SectionFilter, type FilterGroupDef } from './SectionFilter';

// BPA-130: the section filter pill and panel of the templates.
const MANY = Array.from({ length: 9 }, (_, i) => ({ value: `Name ${i + 1}`, count: String(i) }));
const GROUPS: FilterGroupDef[] = [
  { key: 'big', label: 'Big group', values: MANY },
  { key: 'small', label: 'Small group', values: [{ value: 'One', count: '3' }] },
];

function setup(selected: Record<string, string[]> = {}) {
  const fns = { onToggle: vi.fn(), onSelectAll: vi.fn(), onClear: vi.fn() };
  render(<SectionFilter groups={GROUPS} selected={selected} {...fns} />);
  return fns;
}

describe('SectionFilter', () => {
  afterEach(cleanup);

  it('countsTheSelectedValuesInThePill', () => {
    setup({ big: ['Name 1', 'Name 2'], small: ['One'] });

    expect(screen.getByRole('button', { name: 'Filter (3)' })).toBeInTheDocument();
  });

  it('opensOnEnterAndEscapeClosesAndReturnsFocusToThePill', async () => {
    setup();
    const user = userEvent.setup();
    const pill = screen.getByRole('button', { name: 'Filter' });

    pill.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Section filters' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(pill).toHaveFocus();
  });

  it('movesFocusToTheFirstGroupWhenItOpens', async () => {
    setup();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Filter' }));

    expect(within(screen.getByRole('group', { name: 'Big group' })).getByRole('button', { name: /Big group/ })).toHaveFocus();
  });

  it('offersASearchBoxOnlyForMoreThanEightValuesAndNarrowsThem', async () => {
    setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Filter' }));
    const big = within(screen.getByRole('group', { name: 'Big group' }));
    await user.click(big.getByRole('button', { name: /Big group/ }));

    await user.type(big.getByRole('searchbox'), 'name 9');

    expect(big.getByRole('checkbox', { name: /Name 9/ })).toBeInTheDocument();
    expect(big.queryByRole('checkbox', { name: /Name 1 / })).not.toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Small group' })).queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('togglesAValueAndClears', async () => {
    const fns = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Filter' }));

    await user.click(within(screen.getByRole('group', { name: 'Small group' })).getByRole('checkbox', { name: /One/ }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(fns.onToggle).toHaveBeenCalledWith('small', 'One');
    expect(fns.onClear).toHaveBeenCalled();
  });
});
