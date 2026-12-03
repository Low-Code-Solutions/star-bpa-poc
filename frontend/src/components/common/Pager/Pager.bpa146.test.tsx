import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pager } from './Pager';

// BPA-146 CP1, row A21: the pager of the prototype: a navigation named "Pages" with "1–10 of 23" (an en dash), "‹" (aria "Previous page"), up to five numbered buttons (aria "Page n", the current
// one aria-current) and "›" (aria "Next page"); ten rows a page; drawn only when there is more than one page.
afterEach(cleanup);

describe('BPA-146 Pager', () => {
  it('BPA146_pagerShowsTheRangeWithAnEnDashAndTheNumberedPages', () => {
    render(<Pager page={0} total={23} onChange={() => undefined} />);
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(nav).getByText('1–10 of 23')).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Previous page' })).toHaveTextContent('‹');
    expect(within(nav).getByRole('button', { name: 'Next page' })).toHaveTextContent('›');
    expect(within(nav).getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'true');
    expect(within(nav).getByRole('button', { name: 'Page 3' })).not.toHaveAttribute('aria-current', 'true');
    expect(within(nav).queryByRole('button', { name: 'Page 4' })).not.toBeInTheDocument();
  });

  it('BPA146_pagerShowsTheLastPartialPage', () => {
    render(<Pager page={2} total={23} onChange={() => undefined} />);
    expect(screen.getByText('21–23 of 23')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('BPA146_pagerGoesToThePageThatIsClickedAndToThePreviousAndNext', async () => {
    const onChange = vi.fn();
    render(<Pager page={1} total={50} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Page 4' }));
    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([3, 0, 2]);
  });

  it('BPA146_pagerShowsAtMostFivePageButtonsAroundTheCurrentPage', () => {
    render(<Pager page={6} total={150} onChange={() => undefined} />); // 15 pages
    const numbered = screen.getAllByRole('button', { name: /^Page \d+$/ }).map((b) => b.textContent);
    expect(numbered).toEqual(['5', '6', '7', '8', '9']);
    expect(screen.getByRole('button', { name: 'Page 7' })).toHaveAttribute('aria-current', 'true');
  });

  it('BPA146_pagerAtTheEdgesKeepsFiveButtons', () => {
    const { rerender } = render(<Pager page={0} total={150} onChange={() => undefined} />);
    expect(screen.getAllByRole('button', { name: /^Page \d+$/ }).map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5']);
    rerender(<Pager page={14} total={150} onChange={() => undefined} />);
    expect(screen.getAllByRole('button', { name: /^Page \d+$/ }).map((b) => b.textContent)).toEqual([
      '11',
      '12',
      '13',
      '14',
      '15',
    ]);
  });

  it('BPA146_pagerIsNotDrawnForTenRowsOrFewer', () => {
    const { container, rerender } = render(<Pager page={0} total={10} onChange={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<Pager page={0} total={11} onChange={() => undefined} />);
    expect(screen.getByText('1–10 of 11')).toBeInTheDocument();
  });
});
