import { describe, expect, it } from 'vitest';
import { render, screen } from '@tests/test-utils';
import { WorkPackList } from './WorkPackList';

// BPA-148: the list toolbar is one line: the search (with its icon) first, then the Projects picker, Week ending and the Filter pill at the right.
describe('Work Packs list toolbar', () => {
  it('BPA148_theSearchComesFirstAndTheFiltersFollowInOneLine', async () => {
    const api = { GET: async () => ({ data: [], response: new Response('[]') }) } as never;
    render(<WorkPackList api={api} />);
    const tools = (await screen.findByRole('searchbox', { name: 'Search Work Packs' })).parentElement as HTMLElement;
    const order = Array.from(tools.children).map(
      (c) => (c as HTMLElement).textContent || (c as HTMLInputElement).placeholder || c.tagName,
    );
    expect(order[0]).toBe('Search Work Packs');
    expect(order[1]).toMatch(/^Projects:/);
    expect(order[2]).toMatch(/^Week ending/);
    expect(order[3]).toMatch(/^Filter/);
  });
});
