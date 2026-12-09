import { describe, expect, it } from 'vitest';
import { render, screen } from '@tests/test-utils';
import { DonutCard, type DonutRow } from './DonutCard';

const rows = (n: number): DonutRow[] =>
  Array.from({ length: n }, (_, i) => ({ label: `P${i}`, value: String(n - i), share: n - i, color: `#00${i % 10}000` }));

describe('DonutCard with many rows', () => {
  it('draws one slice per row, so the ring stays a full coloured circle, and the long list scrolls in its box', () => {
    const { container } = render(<DonutCard total={123} unit="projects" alt="123 projects" rows={rows(123)} />);
    expect(screen.getAllByText(/^P\d+$/)).toHaveLength(123);
    expect(screen.getByRole('img', { name: '123 projects' }).style.background).not.toContain('#c9ced6');
    expect(container.querySelector('.donut-card__rows')?.hasAttribute('data-many')).toBe(true);
  });

  it('does not scroll a short list', () => {
    const { container } = render(<DonutCard total={3} unit="projects" alt="3 projects" rows={rows(3)} />);
    expect(container.querySelector('.donut-card__rows')?.hasAttribute('data-many')).toBe(false);
  });
});

describe('DonutCard total', () => {
  it('shortens a total of ten thousand or more so it fits in the ring and keeps the full figure as the tooltip', () => {
    render(<DonutCard total={1920810} unit="h" alt="hours" rows={rows(3)} />);
    const total = screen.getByText('1.92M');
    expect(total.getAttribute('title')).toBe('1,920,810');
  });

  it('shows a small total in full', () => {
    render(<DonutCard total={1283} unit="Work Packs" alt="wp" rows={rows(3)} />);
    expect(screen.getByText('1283')).toBeTruthy();
  });
});
