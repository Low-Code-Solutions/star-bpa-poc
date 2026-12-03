const KINDS: Record<string, string> = {
  Draft: 'draft',
  Released: 'released',
  'In Progress': 'in-progress',
  Completed: 'completed',
  Open: 'open',
  Closed: 'closed',
  Locked: 'locked',
};

/**
 * A status as the prototype draws it: bold coloured text, no background (Draft #B54708, Released #1B7A99, In Progress #1F4E79, Completed #1F6B42, Open #1F6B42, Closed and Locked #475467,
 * anything else the default text colour). BPA-146. No status shows the dash used for an empty cell.
 */
export function StatusPill({ status }: { status: string | null | undefined }) {
  if (!status) {
    return <>–</>;
  }
  return <span className={`status-pill status-pill--${KINDS[status] ?? 'other'}`}>{status}</span>;
}
