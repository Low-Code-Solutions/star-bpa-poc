import { describe, expect, it } from 'vitest';
import { countBy, valueBy } from './groups';

describe('countBy', () => {
  it('BPA118_aValueWithNoTextIsNotSetAndTheSharesAddUpToTheTotal', () => {
    const rows = [{ k: 'Module' }, { k: 'Module' }, { k: 'Skid' }, { k: undefined }, { k: '' }];

    const shares = countBy(rows, (r) => r.k);

    expect(shares).toEqual([
      { label: 'Module', count: 2 },
      { label: 'Skid', count: 1 },
      { label: 'Not set', count: 2 }, // Not set is always last, whatever its count
    ]);
    expect(shares.reduce((s, x) => s + x.count, 0)).toBe(rows.length);
  });

  it('BPA118_aFixedOrderKeepsTheOrderAndShowsAZeroShare', () => {
    const shares = countBy([{ k: 'Released' }], (r) => r.k, ['Draft', 'Released', 'In Progress']);

    expect(shares).toEqual([
      { label: 'Draft', count: 0 },
      { label: 'Released', count: 1 },
      { label: 'In Progress', count: 0 },
    ]);
  });
});

describe('valueBy', () => {
  it('BPA118_sumsAValueByKeyAndKeepsTheLargestFirst', () => {
    const rows = [
      { p: 'PRJ-140', h: 10 },
      { p: 'PRJ-139', h: 30 },
      { p: 'PRJ-140', h: 25 },
    ];

    expect(
      valueBy(
        rows,
        (r) => r.p,
        (r) => r.h,
      ),
    ).toEqual([
      { label: 'PRJ-140', count: 35 },
      { label: 'PRJ-139', count: 30 },
    ]);
  });
});

import { splitBy } from './groups';

describe('splitBy (BPA-118 PR 2: Manpower by Yard Supervisor or Department)', () => {
  it('BPA118_manpowerSplitsDirectHireAndRentalByTheKeyLargestFirstUnknownLast', () => {
    const w = (employeeType: string, key?: string) => ({ employeeType, key });
    const rows = [
      w('Direct Hire', 'B'),
      w('Rental', 'B'),
      w('Direct Hire', 'A'),
      w('Direct Hire'),
      w('Direct Hire', 'B'),
      w('Rental'),
    ];
    expect(splitBy(rows, (r) => r.key, 'No supervisor')).toEqual([
      { label: 'B', directHire: 2, rental: 1 },
      { label: 'A', directHire: 1, rental: 0 },
      { label: 'No supervisor', directHire: 1, rental: 1 },
    ]);
  });
});
