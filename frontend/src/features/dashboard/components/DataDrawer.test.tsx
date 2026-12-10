import { afterEach, describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router';
import userEvent from '@testing-library/user-event';
import { cleanup, render, screen } from '@tests/test-utils';
import { DataDrawer } from './DataDrawer';

// BPA-148: the side panel as the prototype draws it: search, boxed table, an eye per linked row, "1–20 of N" with ‹ Previous / Next ›.
const rows = Array.from({ length: 42 }, (_, i) => [
  `WP-${String(i + 1).padStart(6, '0')}`,
  `FC-2026-${String((i % 5) + 1).padStart(3, '0')}`,
]);
const data = {
  title: 'Progress retractions waiting for the Project Manager',
  rule: 'A rule.',
  head: ['Work Pack', 'Project'],
  rows,
  links: rows.map((r) => `/workpacks/${r[0]}`),
};

describe('DataDrawer', () => {
  afterEach(cleanup);

  it('BPA148_thePanelPagesTwentyRowsWithTheCountAndPreviousNext', async () => {
    const user = userEvent.setup();
    render(<DataDrawer kicker="Needs attention" data={data} onClose={() => {}} />);
    expect(screen.getByText('1–20 of 42')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '‹ Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next ›' }));
    expect(screen.getByText('21–40 of 42')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Search this list'), 'WP-000042');
    expect(screen.getByText('1–1 of 1')).toBeInTheDocument();
  });

  it('BPA148_theEyeOfARowOpensItsWorkPack', async () => {
    const user = userEvent.setup();
    render(
      <Routes>
        <Route path="/" element={<DataDrawer kicker="Needs attention" data={data} onClose={() => {}} />} />
        <Route path="/workpacks/:n" element={<p>Work Pack page</p>} />
      </Routes>,
    );
    await user.type(screen.getByPlaceholderText('Search this list'), 'WP-000007');
    await user.click(screen.getByRole('button', { name: 'Open WP-000007' })); // the link follows its row after a search
    expect(await screen.findByText('Work Pack page')).toBeInTheDocument();
  });
});
