import type { ReactNode } from 'react';
import { Icon } from '@/components/common/Icon';

/**
 * The loading, no-data and error states of docs/ui-prototype/90-State-loading.html, 91-State-no-data.html and 92-State-error.html (BPA-137, U-D101).
 * LoadingState replaces Spinner; ErrorState is for a failed load only (form and validation messages stay on ErrorMessage, ADR 0006).
 */

/** Six skeleton cards and the status text. 3 columns, 2 at 1100 px or less, 1 at 640 px or less (the template's `g2c`, in global.css). */
export function LoadingState({ cards = 6 }: { cards?: number }) {
  return (
    <>
      <div className="state-skeleton" aria-busy="true" aria-label="Loading data">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="state-skeleton__card" />
        ))}
      </div>
      <span role="status" className="state-status">
        Loading the latest approved data…
      </span>
    </>
  );
}

/**
 * "No data for this selection" (or, with `noProject`, "No project selected"). The action button is drawn only when the page passes an `action`: a page without
 * filters has nothing to clear (plan BPA-137, D17).
 */
export function EmptyState({
  title,
  text,
  action,
  noProject = false,
}: {
  title?: string;
  text?: string;
  action?: { label: string; onClick: () => void };
  noProject?: boolean;
}) {
  const heading = title ?? (noProject ? 'No project selected' : 'No data for this selection');
  const body =
    text ??
    (noProject
      ? 'Select at least one project in the Projects list, or select all.'
      : 'No Work Packs, hours or tasks match the projects, dates and filters you chose. Widen the date range or clear filters.');
  return (
    <div className="state-empty">
      <Icon name="empty" size={40} strokeWidth={1.6} stroke="#7A868C" />
      <strong>{heading}</strong>
      <span>{body}</span>
      {action ? (
        <button type="button" className="state-empty__action" onClick={action.onClick}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

/** "We couldn’t load your data." with "Try again" and no figures (the template's curly apostrophe; the Gherkin has a straight one: plan Q1). */
export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="state-error">
      <Icon name="warn" size={20} stroke="#B42318" />
      <div className="state-error__text">
        <strong>We couldn’t load your data.</strong>
        <div>
          The data service did not answer, so nothing is shown rather than old figures. Try again; if it continues, contact the
          POC support team.
        </div>
      </div>
      <button type="button" className="state-error__retry" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** What a read needs for the states: the fields every TanStack query result has (a plain, an infinite or a placeholder query). */
type Read<T> = { data: T | undefined; isError: boolean; isFetching: boolean; refetch: () => unknown; error?: unknown };

/** A read the service answered with a 4xx (no project of this user, a date it refuses): an answer, not an outage, so it never shows the red "did not answer" error. */
export class ReadRefused extends Error {
  constructor(
    readonly status: number,
    what: string,
  ) {
    super(`${what} could not be read (${status})`);
  }
}

const isRefused = (error: unknown) => error instanceof ReadRefused;

/** The state a read is in: an error wins over any data the query still holds (never old figures under an error). `isFailed` is for reads that report a failure as a value (null). */
function stateOf<T>(query: Read<T>, isFailed?: (data: T) => boolean): 'loading' | 'error' | 'ready' {
  const { data } = query;
  if (query.isError || (data !== undefined && isFailed?.(data) === true)) {
    // After "Try again" the request is pending again: show the skeleton, not the old error.
    return query.isFetching ? 'loading' : 'error';
  }
  return data === undefined ? 'loading' : 'ready';
}

/** Draws only the loading or the error state of a read, and nothing once the read is ready: for screens that draw their data themselves. */
export function QueryStatus<T>({ query, isFailed, cards }: { query: Read<T>; isFailed?: (data: T) => boolean; cards?: number }) {
  const state = stateOf(query, isFailed);
  if (state === 'loading') {
    return <LoadingState cards={cards} />;
  }
  if (state !== 'error') return null;
  return isRefused(query.error) ? (
    <EmptyState
      title="Not enough data to show these records"
      text="There is nothing you may see for these projects and dates. Check that projects are assigned to you, or widen the dates."
    />
  ) : (
    <ErrorState onRetry={() => void query.refetch()} />
  );
}

/** The one place that decides what a read shows: error, then loading, then empty, then the data. */
export function QueryState<T>({
  query,
  isEmpty,
  isFailed,
  empty,
  children,
}: {
  query: Read<T>;
  isEmpty: (data: T) => boolean;
  isFailed?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const state = stateOf(query, isFailed);
  if (state !== 'ready') {
    return <QueryStatus query={query} isFailed={isFailed} />;
  }
  const data = query.data as T;
  return <>{isEmpty(data) ? (empty ?? <EmptyState />) : children(data)}</>;
}
