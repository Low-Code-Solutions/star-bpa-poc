import { describe, expect, it } from 'vitest';
import { matchingProjects } from './projectFilters';

const P = [
  { projectRef: 'PRJ-139', facilityType: 'Module', health: 'Behind plan' },
  { projectRef: 'PRJ-140', facilityType: 'Skid', health: 'On plan' },
  { projectRef: 'PRJ-142', health: 'On plan' },
];

describe('BPA118 project filters', () => {
  it('BPA118_noPickSelectsEveryProject', () => {
    expect(matchingProjects(P, { facilityType: [], health: [] })).toBeNull();
  });
  it('BPA118_aPickKeepsTheProjectsWithThatValueAndGroupsAreAnded', () => {
    expect(matchingProjects(P, { facilityType: ['Module', 'Skid'], health: [] })).toEqual(['PRJ-139', 'PRJ-140']);
    expect(matchingProjects(P, { facilityType: ['Module', 'Skid'], health: ['On plan'] })).toEqual(['PRJ-140']);
    expect(matchingProjects(P, { facilityType: ['Module'], health: ['On plan'] })).toEqual([]);
  });
  it('BPA118_aProjectWithNoFacilityTypeFailsAFacilityTypePick', () => {
    expect(matchingProjects(P, { facilityType: ['Skid'], health: [] })).toEqual(['PRJ-140']);
  });
});
