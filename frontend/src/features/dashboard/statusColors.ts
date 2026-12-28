import { PALETTE } from '@/styles/palette';

/** The Work Pack status colours of the dashboard (docs/ui-prototype/03-Personas-all.html): one map for the status tabs and the project bars (BPA-127, BPA-128). */
export const STATUS_COLORS: Record<string, string> = {
  Draft: '#b88a00',
  Released: PALETTE.blueMid,
  'In Progress': PALETTE.primary,
  Completed: '#2e9a5e',
};
