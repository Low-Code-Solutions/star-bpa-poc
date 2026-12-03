import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  DashboardManHours,
  DashboardManpower,
  DashboardProject,
  DashboardProjects,
  DashboardTimeSheets,
  DashboardWork,
  DashboardWorkPackHours,
  DashboardWorker,
  DashboardWorkers,
} from '@/types/api';

// BPA-139 (S1 of BPA-138): the nine dashboard reads of the PR #85 contract are named in src/types/api.ts, from the generated schema (npm run gen:api). A type-level test: `tsc --noEmit`
// fails when a name is missing or a field is not in the contract. No behaviour changes in this Story: dashboard.types.ts and every read stay as they are (the SOURCES table was deleted in BPA-144).
describe('dashboard contract types (BPA-139)', () => {
  it('BPA139_theNineDashboardReadsAreNamedFromTheGeneratedContract', () => {
    expectTypeOf<DashboardWork>().toHaveProperty('statuses');
    expectTypeOf<DashboardManHours>().toHaveProperty('estimatedHours');
    expectTypeOf<DashboardManpower>().toHaveProperty('directHire');
    expectTypeOf<DashboardTimeSheets>().toHaveProperty('yardSupervisors');
    expectTypeOf<DashboardWorkPackHours>().toHaveProperty('rows');
    expectTypeOf<DashboardWorkers>().toHaveProperty('rows');
    expectTypeOf<DashboardWorker>().toHaveProperty('onLeave');
    expectTypeOf<DashboardProjects>().toHaveProperty('rows');
    expectTypeOf<DashboardProject>().toHaveProperty('live');
    expect(true).toBe(true);
  });
});
