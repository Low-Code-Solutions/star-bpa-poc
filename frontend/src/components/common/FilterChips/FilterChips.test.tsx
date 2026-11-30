import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { FilterChips } from './FilterChips';

// BPA-129: the filter chips of the templates (a chip per active filter and "Clear all").
describe('FilterChips', () => {
  afterEach(cleanup);

  it('drawsNothingWhileNoFilterIsSet', () => {
    const { container } = render(<FilterChips chips={[]} onRemove={() => {}} onClear={() => {}} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('drawsAChipPerFilterAndRemovesOneOrAll', async () => {
    const onRemove = vi.fn();
    const onClear = vi.fn();
    render(
      <FilterChips
        chips={[
          { key: 'status', label: 'Work Pack status: Draft' },
          { key: 'project', label: 'Project: PRJ-139' },
        ]}
        onRemove={onRemove}
        onClear={onClear}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Remove filter Work Pack status: Draft' }));
    expect(onRemove).toHaveBeenCalledWith('status');
    expect(screen.getByRole('button', { name: 'Remove filter Project: PRJ-139' })).toHaveTextContent('Project: PRJ-139 ×');
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
