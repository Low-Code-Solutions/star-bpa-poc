/** The quick date picks of the Leadership header (BPA-118 PR 2; docs/ui-prototype/02-Leadership-dashboard.html: its five labels). Pure. ASSUMPTION for the arithmetic: the prototype fixes its dates; here they follow the business date. */
const DAY = 86_400_000;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

export type QuickPick = { label: string; from: string; to: string };

export function quickPicks(today: string, openWeek: { from: string; to: string }): QuickPick[] {
  const lastWeekTo = shift(openWeek.to, -7);
  return [
    { label: 'This week (open)', from: openWeek.from, to: openWeek.to },
    { label: 'Last week', from: shift(openWeek.from, -7), to: lastWeekTo },
    { label: 'Last 4 weeks', from: shift(lastWeekTo, -27), to: lastWeekTo },
    { label: 'Month to date', from: `${today.slice(0, 8)}01`, to: today },
    { label: 'Last 3 months', from: shift(today, -91), to: today },
  ];
}
