import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { EmptyState, ErrorState, LoadingState, QueryState, QueryStatus, ReadRefused } from './StateView';

// BPA-137: the three states of docs/ui-prototype/90, 91 and 92, and the rule that an error wins over any data a query still holds.
describe('StateView', () => {
  afterEach(cleanup);

  it('LoadingState draws six skeleton cards, aria-busy, and the status text', () => {
    render(<LoadingState />);

    const busy = screen.getByLabelText('Loading data');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy.children).toHaveLength(6);
    expect(busy).toHaveClass('state-skeleton'); // 3 columns, 2 at 1100 px or less, 1 at 640 px or less (global.css, as the template's g2c)
    expect(screen.getByRole('status')).toHaveTextContent('Loading the latest approved data…');
  });

  it('EmptyState says "No data for this selection" and draws no button without an action', () => {
    render(<EmptyState />);

    expect(screen.getByText('No data for this selection')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('EmptyState with an action draws "Clear all filters" and calls it', async () => {
    const onClick = vi.fn();
    render(<EmptyState action={{ label: 'Clear all filters', onClick }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('EmptyState with no project says "No project selected" and offers "Select all projects"', () => {
    render(<EmptyState noProject action={{ label: 'Select all projects', onClick: () => {} }} />);

    expect(screen.getByText('No project selected')).toBeInTheDocument();
    expect(screen.getByText('Select at least one project in the Projects list, or select all.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select all projects' })).toBeInTheDocument();
  });

  it('ErrorState is an alert with the template text, and "Try again" calls onRetry once per press', async () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load your data.');
    expect(screen.getByText(/nothing is shown rather than old figures/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  const read = (over: Partial<{ data: string[] | undefined; isError: boolean; isFetching: boolean }>) => ({
    data: ['row'] as string[] | undefined,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
    ...over,
  });

  it('QueryState shows the error, not the data, when the query is in error and still holds data', () => {
    render(
      <QueryState query={read({ isError: true })} isEmpty={(d) => d.length === 0}>
        {(d) => <p>{d[0]}</p>}
      </QueryState>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('row')).not.toBeInTheDocument();
  });

  it('QueryState shows the skeleton while loading and again while "Try again" is pending', () => {
    const { rerender } = render(
      <QueryState query={read({ data: undefined })} isEmpty={() => false}>
        {() => <p>data</p>}
      </QueryState>,
    );
    expect(screen.getByLabelText('Loading data')).toBeInTheDocument();

    rerender(
      <QueryState query={read({ isError: true, isFetching: true })} isEmpty={() => false}>
        {() => <p>data</p>}
      </QueryState>,
    );
    expect(screen.getByLabelText('Loading data')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('QueryState treats a null result as a failed read, an empty list as no data, and a list as data', () => {
    const { rerender } = render(
      <QueryState
        query={read({ data: null as unknown as string[] })}
        isFailed={(d) => d === null}
        isEmpty={(d) => d.length === 0}
      >
        {() => <p>data</p>}
      </QueryState>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <QueryState query={read({ data: [] })} isEmpty={(d) => d.length === 0}>
        {() => <p>data</p>}
      </QueryState>,
    );
    expect(screen.getByText('No data for this selection')).toBeInTheDocument();

    rerender(
      <QueryState query={read({})} isEmpty={(d) => d.length === 0}>
        {(d) => <p>{d[0]}</p>}
      </QueryState>,
    );
    expect(screen.getByText('row')).toBeInTheDocument();
  });

  it('BPA_aRefusedReadShowsNotEnoughDataNotTheRedError', () => {
    // The service answered 403: it did not fail, so no red "We couldn’t load your data" and no "did not answer".
    render(
      <QueryStatus
        query={{
          data: undefined,
          isError: true,
          isFetching: false,
          refetch: vi.fn(),
          error: new ReadRefused(403, 'The work figures'),
        }}
      />,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Not enough data to show these records')).toBeInTheDocument();
  });

  it('BPA_aServiceFailureKeepsTheRedError', () => {
    render(
      <QueryStatus query={{ data: undefined, isError: true, isFetching: false, refetch: vi.fn(), error: new Error('boom') }} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load your data.');
  });
});
