type StageInput = {
  status: string;
  plannedStartDate?: string | null;
  assignmentState?: string | null;
  approvedPct?: number | null;
};

/**
 * The Stage of a Work Pack as docs/ui-prototype writes it (BPA-146), derived from what the detail read holds: the status, whether it is scheduled (a planned start), its assignment state and whether
 * a print is stored. The prototype's seven texts are used as written. ASSUMPTION texts (no prototype text covers them): "Released · scheduled · print pending" (scheduled, the print is stored a moment
 * later), "Released · replacing a Worker", and "Completed" when the approved percentage is not 100. "Confirmed · waiting for release sign-off" cannot be told apart: a confirmed Work Pack still reads
 * Draft, so it shows "Draft · to confirm" (the open tasks panel names the waiting task).
 */
export function stageOf(summary: StageInput, printed: boolean): string {
  switch (summary.status) {
    case 'Draft':
      return 'Draft · to confirm';
    case 'Released':
      if (summary.assignmentState === 'Assigning') return 'Released · assigning Workers';
      if (summary.assignmentState === 'Replacing') return 'Released · replacing a Worker';
      if (!summary.plannedStartDate) return 'Released · to schedule';
      return printed ? 'Released · scheduled and printed · waiting for assignment file' : 'Released · scheduled · print pending';
    case 'In Progress':
      return 'In Progress · Workers assigned · hours being booked';
    case 'Completed':
      return summary.approvedPct === 100 ? 'Completed · approved at 100%' : 'Completed';
    default:
      return summary.status;
  }
}

/** The assignment state in the words of the prototype ("Assigned", "Awaiting file"); the dash of an empty cell when there is none. */
export function assignmentWord(state?: string | null): string {
  switch (state) {
    case 'AwaitingFile':
      return 'Awaiting file';
    case 'Assigned':
    case 'Assigning':
    case 'Replacing':
      return state;
    default:
      return '–';
  }
}
