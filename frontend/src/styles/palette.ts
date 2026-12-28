/**
 * The portal's colours for places that cannot use a CSS variable (inline styles, chart arrays). The same values as the :root tokens of global.css:
 * keep the two in step. Chart series in order, then the colours with a fixed meaning.
 */
export const PALETTE = {
  primary: '#00235A',
  primaryDark: '#001A43',
  primaryTint: '#E6EBF4',
  accent: '#FEBC35',
  text: '#232323',
  blueMid: '#4A6FA5',
  blueDeep: '#1A3F7D',
  blueSoft: '#9DB4D6',
  green: '#3FA36B',
  grey: '#A0AAB0',
} as const;

/** Chart series, in order. */
export const SERIES: string[] = [
  PALETTE.primary,
  PALETTE.accent,
  PALETTE.blueMid,
  PALETTE.green,
  PALETTE.blueDeep,
  PALETTE.blueSoft,
  PALETTE.grey,
];

/** Man-hours charts: Actual and Estimated. */
export const MANHOURS = { actual: PALETTE.primary, estimated: PALETTE.blueSoft } as const;

/** Project stages: Confirmed, Budgeted, In Progress. */
export const STAGES = { Confirmed: PALETTE.blueSoft, Budgeted: PALETTE.blueMid, 'In Progress': PALETTE.primary } as const;
