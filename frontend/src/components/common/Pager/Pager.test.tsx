import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { Pager } from './Pager';

// BPA-136: the "x-y of n" pager of the list screens.
describe('Pager', () => {
  afterEach(cleanup);

  it('drawsNothingForOnePage', () => {
    const { container } = render(<Pager page={0} total={10} onChange={() => {}} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('showsTheRangeAndPagesBothWays', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Pager page={1} total={25} onChange={onChange} />);

    expect(screen.getByText('11-20 of 25')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await user.click(screen.getByRole('button', { name: 'Previous page' }));

    expect(onChange).toHaveBeenNthCalledWith(1, 2);
    expect(onChange).toHaveBeenNthCalledWith(2, 0);
  });

  it('disablesPreviousOnTheFirstPageAndNextOnTheLast', () => {
    const { rerender } = render(<Pager page={0} total={12} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();

    rerender(<Pager page={1} total={12} onChange={() => {}} />);

    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('BPA131_pagesInEightsWhenAskedTo', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Pager page={0} total={22} pageSize={8} onChange={onChange} />);

    expect(screen.getByText('1-8 of 22')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(onChange).toHaveBeenCalledWith(1);
  });
});
