import { describe, expect, it } from 'vitest';
import { REPORTS, buildReport, exportDatesError, exportFileName, scopeLabel, type ReportInput } from './reportDefinitions';

const INPUT: ReportInput = {
  projects: [
    {
      projectRef: 'PRJ-139',
      name: 'Synthetic Package A',
      stage: 'In Progress',
      health: 'Behind plan',
      live: true,
      workpacks: 4,
      estimatedHours: 800,
      earnedPct: 40,
      deltaHours: -60,
    },
    {
      projectRef: 'PRJ-142',
      name: 'Synthetic Package C',
      stage: 'Bid',
      health: 'No plan data',
      live: false,
      workpacks: 0,
      estimatedHours: 0,
    },
  ],
  workPacks: [
    {
      workpackNumber: 'WP-1',
      projectRef: 'PRJ-139',
      phases: ['Cutting', 'Welding'],
      estimatedHours: 100,
      earnedHours: 40,
      actualHours: 50,
      status: 'In Progress',
    },
    { workpackNumber: 'WP-2', projectRef: 'PRJ-139', phases: ['Welding'], estimatedHours: 60, earnedHours: 0, actualHours: 5 },
  ],
  phases: [
    { phase: 'Cutting', estimatedHours: 70, actualHours: 20 },
    { phase: 'Welding', estimatedHours: 90, actualHours: 35 },
  ],
  cbs: [{ cbsCode: 'CBS-1', budgetHours: 500, actualHours: 130, earnedHours: 100 }],
};

describe('BPA118 report definitions', () => {
  it('BPA118_theElevenReportsAreTheOnesOfThePrototypeInItsOrder', () => {
    expect(REPORTS.map((r) => `${r.group}: ${r.name}`)).toEqual([
      'Projects: Project report',
      'PPC: Manhour report',
      'PPC: Workpack Report',
      'PPC: Material Traceability report',
      'PMS: Earned %',
      'PMS: Earned Man-hours',
      'PMS: Weekly Progress Summary Report',
      'PMS: Discipline-wise Weekly Report',
      'CCR: Cost Control Report (man-hours)',
      'CCR: CCR Actual Manhour Report (CBS-Activity)',
      'CCR: Monthly Manhour Trend Report (by CBS)',
    ]);
  });

  it('BPA118_eachReportUsesOneOfTheFourShapesOfThePrototype', () => {
    const shape = (name: string) => REPORTS.find((r) => r.name === name)?.shape;
    expect(shape('Workpack Report')).toBe('workpack');
    expect(shape('Material Traceability report')).toBe('workpack');
    expect(shape('Discipline-wise Weekly Report')).toBe('phase');
    expect(shape('CCR Actual Manhour Report (CBS-Activity)')).toBe('cbs');
    expect(shape('Monthly Manhour Trend Report (by CBS)')).toBe('cbs');
    expect(shape('Cost Control Report (man-hours)')).toBe('project');
    expect(shape('Project report')).toBe('project');
  });

  it('BPA118_theFileNameFollowsTheScopeAndDatesWithEnDashes', () => {
    expect(exportFileName('Project report', '2 projects', '2026-11-13', '2026-11-19')).toBe(
      'Project report – 2 projects – 13-Nov-2026 to 19-Nov-2026',
    );
    expect(scopeLabel(2, 2)).toBe('All projects');
    expect(scopeLabel(1, 2)).toBe('1 project');
    expect(scopeLabel(2, 3)).toBe('2 projects');
  });

  it('BPA118_aToDateBeforeTheFromDateGivesTheErrorOfThePrototype', () => {
    expect(exportDatesError('2026-11-19', '2026-11-13')).toBe('To date must not be before From date');
    expect(exportDatesError('2026-11-19', '2026-11-19')).toBeUndefined();
  });

  it('BPA118_theWorkPackShapeListsOneRowPerWorkPack', () => {
    const t = buildReport('workpack', INPUT);
    expect(t.head).toEqual(['Work Pack', 'Project', 'Phases', 'Status', 'Estimated h', 'Earned h', 'Actual h in period']);
    expect(t.rows).toEqual([
      ['WP-1', 'PRJ-139', 'Cutting, Welding', 'In Progress', '100', '40', '50'],
      ['WP-2', 'PRJ-139', 'Welding', '', '60', '0', '5'],
    ]);
  });

  it('BPA118_theProjectShapeListsLiveProjectsOnlyWithTheActualHoursOfThePeriod', () => {
    const t = buildReport('project', INPUT);
    expect(t.head).toEqual([
      'Project',
      'Name',
      'Stage',
      'Work Packs',
      'Estimated h',
      'Earned %',
      'Ahead or behind plan h',
      'Actual h in period',
    ]);
    expect(t.rows).toEqual([['PRJ-139', 'Synthetic Package A', 'In Progress', '4', '800', '40', '-60', '55']]);
  });

  it('BPA118_thePhaseAndCbsShapesGroupTheirOwnFigures', () => {
    expect(buildReport('phase', INPUT).rows).toEqual([
      ['Cutting', '70', '20'],
      ['Welding', '90', '35'],
    ]);
    expect(buildReport('cbs', INPUT).rows).toEqual([['CBS-1', '500', '100', '130']]);
    expect(buildReport('cbs', { ...INPUT, cbs: [] }).rows).toEqual([]);
  });
});
