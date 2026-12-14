/** Which projects the header Filters leave selected (BPA-118 checkpoint 8): a project stays when, in every group that has a pick, its value is one of the picks. No pick at all selects every project (null). Pure. */
export type ProjectAttrs = { projectRef: string; facilityType?: string; health: string; yardConstruction?: string };
export type AttrPicks = { facilityType: string[]; health: string[]; yardConstruction: string[] };

export function matchingProjects(projects: ProjectAttrs[], picks: AttrPicks): string[] | null {
  if (picks.facilityType.length === 0 && picks.health.length === 0 && picks.yardConstruction.length === 0) {
    return null;
  }
  return projects
    .filter(
      (p) =>
        (picks.facilityType.length === 0 || (p.facilityType !== undefined && picks.facilityType.includes(p.facilityType))) &&
        (picks.health.length === 0 || picks.health.includes(p.health)) &&
        (picks.yardConstruction.length === 0 ||
          (p.yardConstruction !== undefined && picks.yardConstruction.includes(p.yardConstruction))),
    )
    .map((p) => p.projectRef);
}
