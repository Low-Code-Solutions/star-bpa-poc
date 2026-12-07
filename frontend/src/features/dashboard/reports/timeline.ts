/** The Timeline of the Project list (BPA-118; docs/ui-prototype/02-Leadership-dashboard.html): a bar per project from the first Work Pack start to the last end, fill = earned %, the Work Packs under it. Pure. */
export type TimelineWorkPack = {
  workpackNumber: string;
  projectRef: string;
  status: string;
  plannedStart?: string;
  plannedEnd?: string;
  estimatedHours: number;
  earnedHours: number;
};

const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function timeline({
  workpacks,
  projects,
  today,
}: {
  workpacks: TimelineWorkPack[];
  projects: { projectRef: string; name: string }[];
  today: string;
}) {
  const scheduled = workpacks.filter((w) => w.plannedStart && w.plannedEnd); // a Work Pack with no schedule (a Draft) has no bar
  const starts = scheduled.map((w) => w.plannedStart as string);
  const ends = scheduled.map((w) => w.plannedEnd as string);
  const from = starts.length ? starts.reduce((a, b) => (a < b ? a : b)) : today;
  const to = ends.length ? ends.reduce((a, b) => (a > b ? a : b)) : today;
  const span = Math.max(1, (utc(to) - utc(from)) / DAY + 1);
  const at = (iso: string) => ((utc(iso) - utc(from)) / DAY / span) * 100;
  const bar = (start: string, end: string) => ({
    leftPct: at(start),
    widthPct: (((utc(end) - utc(start)) / DAY + 1) / span) * 100,
  });
  const rows = projects
    .map((p) => {
      const mine = scheduled
        .filter((w) => w.projectRef === p.projectRef)
        .sort((a, b) => (a.plannedStart as string).localeCompare(b.plannedStart as string));
      if (mine.length === 0) {
        return null;
      }
      const start = mine.map((w) => w.plannedStart as string).reduce((a, b) => (a < b ? a : b));
      const end = mine.map((w) => w.plannedEnd as string).reduce((a, b) => (a > b ? a : b));
      const estimated = mine.reduce((s, w) => s + w.estimatedHours, 0);
      const earned = mine.reduce((s, w) => s + w.earnedHours, 0);
      return {
        projectRef: p.projectRef,
        name: p.name,
        start,
        end,
        ...bar(start, end),
        earnedPct: estimated > 0 ? Math.round((earned / estimated) * 100) : 0,
        workpacks: mine.map((w) => ({
          workpackNumber: w.workpackNumber,
          status: w.status,
          start: w.plannedStart as string,
          end: w.plannedEnd as string,
          ...bar(w.plannedStart as string, w.plannedEnd as string),
          earnedPct: w.estimatedHours > 0 ? Math.round((w.earnedHours / w.estimatedHours) * 100) : 0,
        })),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  return { axis: { from, to }, todayPct: Math.min(100, Math.max(0, at(today))), rows };
}
