import type { CreateWorkPackForm } from './workpacks.types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function longDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** BPA-148: the baseline of the chosen activity; a side that is absent is not checked. */
export interface Baseline {
  start?: string | null;
  end?: string | null;
}

/** The baseline rule for the Date to complete (18 Dec 2026; ASSUMPTION): the same texts as the save step. */
export function completionBaselineMessage(date: string, baseline?: Baseline): string | undefined {
  if (!date || !baseline) return undefined;
  if (baseline.start && date < baseline.start)
    return `Date to complete cannot be before the project baseline start (${longDate(baseline.start)})`;
  if (baseline.end && date > baseline.end)
    return `Date to complete cannot be after the project baseline end (${longDate(baseline.end)})`;
  return undefined;
}

/**
 * The Create Work Pack screen's field checks (09 S14, D56): required, man hours > 0 / 2 decimals / 99,999.99, no past date.
 * The save step re-checks all of these and the cross-field rules (duplicate phase or material) and returns its own messages.
 * {@code today} is the business date (Riyadh) from the server, so the check agrees with the save step (BPA-82); undefined while it is not yet
 * known: the past-date check is skipped and the save step decides.
 */
export function fieldMessages(form: CreateWorkPackForm, today?: string, baseline?: Baseline): string[] {
  const messages: string[] = [];
  const add = (m: string) => {
    if (!messages.includes(m)) {
      messages.push(m);
    }
  };
  if (!form.activityRef) add('Project activity is required');
  if (!form.drawingRef) add('Drawing is required');
  if (form.materials.length === 0) add('At least one material is required');
  if (form.materials.some((m) => !m.phase)) add('Select a phase for each material');
  if (form.phases.some((p) => p.manhours.trim() === '')) add('Assign Manhour to each phase');
  if (!form.departmentRef) add('Department is required');
  if (!form.completionDate) add('Date to complete is required');
  for (const p of form.phases) {
    const text = p.manhours.trim();
    if (text === '') continue;
    const hours = Number(text);
    // More than 2 decimals = not a whole number of hundredths. Checked on the number, so "1e-3" is caught like "0.001".
    const moreThanTwoDecimals = Math.round(hours * 100) / 100 !== hours;
    if (!(hours > 0)) add('Man hours must be greater than 0');
    else if (moreThanTwoDecimals) add('Man hours can have at most 2 decimal places');
    else if (hours > 99999.99) add('Man hours cannot exceed 99,999.99');
  }
  if (form.phases.some((p) => !p.phase)) add('Select a phase for each man-hour line');
  if (form.materials.some((m) => !m.materialRef)) add('Select a material for each material line');
  if (today && form.completionDate && form.completionDate < today) add('Date to complete cannot be in the past');
  const outside = completionBaselineMessage(form.completionDate, baseline);
  if (outside) add(outside);
  return messages;
}
