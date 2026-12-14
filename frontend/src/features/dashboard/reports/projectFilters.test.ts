import { describe, expect, it } from 'vitest';
import { matchingProjects } from './projectFilters';

const P = [
  { projectRef: 'PRJ-139', facilityType: 'Module', health: 'Behind plan', yardConstruction: 'Fabrication & Erection' },
  { projectRef: 'PRJ-140', facilityType: 'Skid', health: 'On plan', yardConstruction: 'Fabrication Engineering' },
  { projectRef: 'PRJ-142', health: 'On plan' },
];

describe('BPA118 project filters', () => {
  it('BPA118_noPickSelectsEveryProject', () => {
    expect(matchingProjects(P, { facilityType: [], health: [], yardConstruction: [] })).toBeNull();
  });
  it('BPA118_aPickKeepsTheProjectsWithThatValueAndGroupsAreAnded', () => {
    expect(matchingProjects(P, { facilityType: ['Module', 'Skid'], health: [], yardConstruction: [] })).toEqual([
      'PRJ-139',
      'PRJ-140',
    ]);
    expect(matchingProjects(P, { facilityType: ['Module', 'Skid'], health: ['On plan'], yardConstruction: [] })).toEqual([
      'PRJ-140',
    ]);
    expect(matchingProjects(P, { facilityType: ['Module'], health: ['On plan'], yardConstruction: [] })).toEqual([]);
  });
  it('BPA118_aProjectWithNoFacilityTypeFailsAFacilityTypePick', () => {
    expect(matchingProjects(P, { facilityType: ['Skid'], health: [], yardConstruction: [] })).toEqual(['PRJ-140']);
  });
  it('BPA148_aYardConstructionPickKeepsTheProjectsWithThatYardAndAProjectWithNoneFailsIt', () => {
    expect(matchingProjects(P, { facilityType: [], health: [], yardConstruction: ['Fabrication & Erection'] })).toEqual([
      'PRJ-139',
    ]);
    expect(matchingProjects(P, { facilityType: [], health: ['On plan'], yardConstruction: ['Fabrication Engineering'] })).toEqual(
      ['PRJ-140'],
    );
  });
});
