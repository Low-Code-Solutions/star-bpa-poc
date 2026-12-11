import { describe, expect, it } from 'vitest';
import { render, screen } from '@tests/test-utils';
import { WorkPackList } from './WorkPackList';

// BPA-148: the list toolbar is one line: the search (with its icon) first, then the Filter pill and the page tools; the Projects picker has the line above it (the prototype).
describe('Work Packs list toolbar', () => {
  it('BPA148_theSearchComesFirstAndTheFiltersFollowInOneLine', async () => {
    const api = { GET: async () => ({ data: [], response: new Response('[]') }) } as never;
    render(<WorkPackList api={api} />);
    const tools = (await screen.findByRole('searchbox', { name: 'Search Work Packs' })).parentElement as HTMLElement;
    const order = Array.from(tools.children).map(
      (c) => (c as HTMLElement).textContent || (c as HTMLInputElement).placeholder || c.tagName,
    );
    expect(order[0]).toBe('Search Work Packs');
    expect(order[1]).toMatch(/^Filter/);
    expect(screen.getByRole('button', { name: /^Projects:/ })).toBeInTheDocument();
  });
});
