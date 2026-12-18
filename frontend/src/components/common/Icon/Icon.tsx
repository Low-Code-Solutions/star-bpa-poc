/** SVG paths of the docs/ui-prototype templates (24 x 24 viewBox, line icons). Decorative: aria-hidden. */
export const ICON_PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  logout: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
  dash: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',
  alert: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 8v4M12 16h.01',
  tasks: 'M9 11l3 3 8-8M20 12v7H4V5h11',
  wp: 'M4 4h16v16H4zM4 10h16M10 10v10',
  hourglass: 'M6 3h12M6 21h12M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  folder: 'M3 6h6l2 2h10v11H3z',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  lock: 'M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z',
  warn: 'M12 3l10 18H2zM12 10v4M12 17v.5',
  empty: 'M3 7h7l2 2h9v11H3zM9 14h6',
  // BPA-146 CP0: the toolbar icons of the prototype (its `add`, `print`, `cal` and `up`)
  plus: 'M12 5v14M5 12h14',
  bell: 'M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0',
  chevronLeft: 'M15 18l-6-6 6-6',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  book: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11',
  file: 'M6 3h9l4 4v14H6zM14 3v5h5',
  close: 'M6 6l12 12M18 6L6 18',
  chat: 'M21 12a8 8 0 01-11.6 7.1L4 20l1.1-4.6A8 8 0 1121 12z',
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function Icon({
  name,
  size = 18,
  strokeWidth = 2,
  stroke = 'currentColor',
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  stroke?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={strokeWidth} aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
