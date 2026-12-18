/**
 * The Schedule Work Pack screen's field checks (09 S14, BPA-11): both planned dates are entered. The lead-time rule and the
 * end-before-start rule belong to the save step (ServiceTask_SaveWorkPackSchedule, D56), which returns the task showing them: the
 * screen does not know the lead time, which is configuration on the backend (D9). The two texts are ASSUMPTIONs (the story
 * states none); the save step answers with the same ones.
 */
/** "03 Nov 2026", the form the save step uses in its texts. */
function longDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]} ${y}`;
}

/**
 * The project baseline rule (17 Dec 2026; ASSUMPTION, no STAR document words it): both dates lie inside the baseline of the Work Pack's activity. The texts are the save step's, each once; a side with no
 * baseline date is not checked. ISO dates compare as text.
 */
export function baselineMessages(
  plannedStart: string,
  plannedEnd: string,
  baselineStart?: string | null,
  baselineEnd?: string | null,
): string[] {
  const dates = [plannedStart, plannedEnd].filter((d) => d !== '');
  const messages: string[] = [];
  if (baselineStart && dates.some((d) => d < baselineStart)) {
    messages.push(`Date cannot be before the project baseline start (${longDate(baselineStart)})`);
  }
  if (baselineEnd && dates.some((d) => d > baselineEnd)) {
    messages.push(`Date cannot be after the project baseline end (${longDate(baselineEnd)})`);
  }
  return messages;
}

export function scheduleMessages(
  plannedStart: string,
  plannedEnd: string,
  baselineStart?: string | null,
  baselineEnd?: string | null,
): string[] {
  const messages: string[] = [];
  if (plannedStart === '') {
    messages.push('Planned start is required');
  }
  if (plannedEnd === '') {
    messages.push('Planned end is required');
  }
  return [...messages, ...baselineMessages(plannedStart, plannedEnd, baselineStart, baselineEnd)];
}
