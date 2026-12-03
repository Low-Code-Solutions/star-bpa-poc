import { describe, expect, it } from 'vitest';
import { can } from '@/features/navigation/navigation';

// BPA-145: which persona may use each page action, written out here (not read from navigation.ts). ASSUMPTION until Khitaba confirms; each row also matches the backend's rule for the action's read or write.
const WHO: Record<string, string[]> = {
  createWorkPack: ['time-method-analyst'], // POST /workpacks
  printWorkPacks: ['time-method-analyst'], // the link on the Work Packs page (the backend also lets production-planner and production-team: hidden by design)
  printList: ['time-method-analyst', 'production-planner', 'production-team'], // the prints list on the Dashboard
  uploadAssignmentFile: ['production-team'],
  projectAssignments: ['ppc-team'],
  bookHours: ['supervisor'], // U-D104: only the Supervisor books
  reopenWeek: ['project-manager'],
  varianceAlerts: ['cost-controller', 'project-manager'],
};
const GROUPS = [
  'time-method-analyst',
  'project-engineer',
  'production-planner',
  'production-team',
  'workpack-owner',
  'supervisor',
  'timekeeper',
  'production-supervisor',
  'ppc-team',
  'project-manager',
  'cost-controller',
  'leadership',
];

describe('BPA-145 can(groups, action)', () => {
  it.each(Object.keys(WHO))('BPA145_canTable_%s', (action) => {
    for (const group of GROUPS) {
      expect(can([group], action as never), `${group} ${action}`).toBe(WHO[action].includes(group));
    }
  });
});
