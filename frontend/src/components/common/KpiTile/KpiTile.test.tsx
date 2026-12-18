import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { DonutCard } from '../DonutCard';
import { ButterflyList, PhaseBars, StackedShareBars } from '../BarList';
import { SectionPanel } from '../SectionPanel';
import { KpiTile } from './KpiTile';

// BPA-127: the shared dashboard widgets (docs/ui-prototype/03-Personas-all.html). Each draws its text; a widget that opens a screen is one button without an icon inside (U-D91).
describe('dashboard widgets', () => {
  afterEach(cleanup);

  it('KpiTileIsAGroupWithoutAnOpenAction', () => {
    render(<KpiTile label="Notifications" value="3" sub="Latest first" />);

    expect(screen.getByRole('group', { name: 'Notifications' })).toHaveTextContent('3');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('KpiTileIsOneButtonWithAnOpenActionAndNoIconInside', async () => {
    const onOpen = vi.fn();
    render(<KpiTile label="My open tasks" value="2" sub="Oldest waiting 5 h" onOpen={onOpen} />);

    const tile = screen.getByRole('button', { name: /My open tasks/ });
    expect(tile.querySelector('svg')).toBeNull();
    await userEvent.click(tile);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('SectionPanelIsARegionNamedByItsHeading', () => {
    render(
      <SectionPanel id="h-x" title="Manpower" subtitle="A line" icon="user">
        <p>content</p>
      </SectionPanel>,
    );

    expect(screen.getByRole('region', { name: 'Manpower' })).toHaveTextContent('content');
    expect(screen.getByRole('heading', { level: 2, name: 'Manpower' })).toBeInTheDocument();
  });

  it('DonutCardShowsTheTotalAndOneRowPerType', async () => {
    const onOpen = vi.fn();
    render(
      <DonutCard
        total={9}
        unit="tasks"
        alt="9 tasks pending"
        rows={[
          { label: 'Draft Work Packs', value: '3', share: 3, color: '#289cc1', onOpen },
          { label: 'Actual man-hours', value: '3,120 h', share: 0, color: '#b88a00' },
        ]}
      />,
    );

    expect(screen.getByRole('img', { name: '9 tasks pending' })).toHaveTextContent('9');
    await userEvent.click(screen.getByRole('button', { name: /Draft Work Packs/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByText('3,120 h')).toBeInTheDocument();
  });

  it('StackedShareBarsShowTheShareFromNinePercentAndOpenTheProject', async () => {
    const onOpen = vi.fn();
    render(
      <StackedShareBars
        onOpen={onOpen}
        rows={[
          {
            name: 'PRJ-139',
            total: 10,
            segments: [
              { label: 'Draft', count: 9, color: '#b88a00' },
              { label: 'Released', count: 1, color: '#4e79c7' },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText('90%')).toBeInTheDocument();
    expect(screen.queryByText('10%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Work Packs for PRJ-139' }));
    expect(onOpen).toHaveBeenCalledWith('PRJ-139');
  });

  it('PhaseBarsShowEstimatedAndActualOnlyAndButterflyListShowsBothSides', () => {
    // BPA-140 (changed from "say over earned in red"): no source splits the earned hours by phase, so there is no Earned bar, no legend entry and no difference text.
    render(
      <>
        <PhaseBars rows={[{ label: 'Welding', estimated: 100, actual: 60, estimatedText: '100 h', actualText: '60 h' }]} />
        <ButterflyList rows={[{ label: 'Welder', left: 6, right: 3 }]} />
      </>,
    );

    expect(screen.getByText('60 h actual')).toBeInTheDocument();
    expect(screen.queryByText(/earned/i)).not.toBeInTheDocument();
    expect(screen.getByText('Direct Hire')).toBeInTheDocument();
    expect(screen.getByText('Rental')).toBeInTheDocument();
    expect(screen.getByText('Welder')).toBeInTheDocument();
  });

  it('BPA148_phaseBarsWithEarnedShowTheThirdBarAndOverOrUnderEarned', () => {
    render(
      <PhaseBars
        rows={[
          {
            label: 'Cutting',
            estimated: 300,
            actual: 120,
            estimatedText: '300 h',
            actualText: '120 h',
            earned: 100,
            earnedText: '100 h',
          },
          {
            label: 'Welding',
            estimated: 200,
            actual: 40,
            estimatedText: '200 h',
            actualText: '40 h',
            earned: 90,
            earnedText: '90 h',
          },
        ]}
      />,
    );

    expect(screen.getByText('Earned (locked)')).toBeInTheDocument();
    expect(screen.getByText('100 h earned')).toBeInTheDocument();
    expect(screen.getByText('20 h over earned')).toHaveClass('phase-row__diff--over');
    expect(screen.getByText('50 h under earned')).not.toHaveClass('phase-row__diff--over');
  });
});
