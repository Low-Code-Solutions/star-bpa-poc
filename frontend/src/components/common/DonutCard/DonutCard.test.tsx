import { describe, expect, it } from 'vitest';
import { render, screen } from '@tests/test-utils';
import { DonutCard, type DonutRow } from './DonutCard';

const rows = (n: number): DonutRow[] =>
  Array.from({ length: n }, (_, i) => ({ label: `P${i}`, value: String(n - i), share: n - i, color: `#00${i % 10}000` }));

describe('DonutCard with many rows', () => {
  it('keeps every row in a scrolling list and draws the ring with the largest slices plus one grey Other slice', () => {
    render(<DonutCard total={123} unit="projects" alt="123 projects" rows={rows(123)} />);
    expect(screen.getAllByText(/^P\d+$/)).toHaveLength(123);
    const ring = screen.getByRole('img', { name: '123 projects' });
    expect(ring.style.background.match(/%\s/g)?.length ?? 0).toBeLessThanOrEqual(8 * 2);
    expect(ring.style.background).toContain('#c9ced6');
  });

  it('draws one slice per row when there are few rows', () => {
    render(<DonutCard total={3} unit="projects" alt="3 projects" rows={rows(3)} />);
    expect(screen.getByRole('img', { name: '3 projects' }).style.background).not.toContain('#c9ced6');
  });
});
