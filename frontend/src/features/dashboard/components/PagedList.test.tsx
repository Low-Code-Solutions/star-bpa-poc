import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { PagedList, type PagedItem } from './PagedList';

// BPA-136: the table block of the Man-hours and Manpower pages.
const items = (n: number): PagedItem[] =>
  Array.from({ length: n }, (_, i) => ({ key: `k${i}`, text: `row ${i}`, cells: [`row ${i}`] }));
const READY = { isPending: false, isLoading: false, isError: false, data: [], refetch: () => {} } as never;
const list = (n: number) => (
  <PagedList
    tone="hours"
    region="Rows"
    tableLabel="Rows"
    columns={['Row']}
    searchLabel="Search rows"
    query={READY}
    items={items(n)}
  />
);

describe('PagedList', () => {
  afterEach(cleanup);

  it('movesBackToTheLastPageWhenTheRowsShrink', async () => {
    const user = userEvent.setup();
    const { rerender } = render(list(12));
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('11–12 of 12')).toBeInTheDocument();

    rerender(list(8));

    expect(screen.queryByText(/of 8/)).not.toBeInTheDocument(); // one page: no pager
    expect(screen.getByText('row 7')).toBeInTheDocument(); // the rows are shown, not an empty page
  });
});
