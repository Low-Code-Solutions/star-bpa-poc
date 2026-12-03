/**
 * The hand-off banner of the prototype (docs/ui-prototype): a green `role="status"` strip with the message and a "×" (aria-label "Dismiss"). BPA-146. No message, nothing drawn.
 */
export function Toast({ message, onDismiss }: { message: string | null | undefined; onDismiss: () => void }) {
  if (!message) {
    return null;
  }
  return (
    <div role="status" className="toast">
      <span className="toast__text">{message}</span>
      <button type="button" className="toast__dismiss" aria-label="Dismiss" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
