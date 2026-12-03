import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SectionPanel } from './SectionPanel';

// BPA-146 (Ahsan, 4 Dec 2026): a section that sits under a page header of the same name (Manpower, Time sheets) draws no second heading. Its heading stays in the page for assistive technology (the region is
// still named by it) but is visually hidden, together with its tile and its sub-line; the actions at the right (the section filter) stay.
afterEach(cleanup);

describe('BPA-146 SectionPanel headless', () => {
  it('BPA146_aSectionDrawsItsHeadingTileAndSubtitleByDefault', () => {
    const { container } = render(
      <SectionPanel
        id="h-x"
        title="Manpower"
        subtitle="Workers who booked hours."
        icon="user"
        actions={<button type="button">Filter</button>}
      >
        <p>body</p>
      </SectionPanel>,
    );
    expect(container.querySelector('.section-panel__title')).not.toHaveClass('visually-hidden');
    expect(container.querySelector('.section-panel__tile')).not.toBeNull();
    expect(screen.getByText('Workers who booked hours.')).toBeInTheDocument();
  });

  it('BPA146_aHeadlessSectionHidesTheHeadingTileAndSubtitleButKeepsTheRegionNameAndTheActions', () => {
    const { container } = render(
      <SectionPanel
        id="h-x"
        title="Manpower"
        subtitle="Workers who booked hours."
        icon="user"
        headless
        actions={<button type="button">Filter</button>}
      >
        <p>body</p>
      </SectionPanel>,
    );
    expect(container.querySelector('.section-panel__title')).toHaveClass('visually-hidden');
    expect(container.querySelector('.section-panel__tile')).toBeNull();
    expect(container.querySelector('.section-panel__sub')).toBeNull();
    expect(screen.getByRole('region', { name: 'Manpower' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
  });
});
