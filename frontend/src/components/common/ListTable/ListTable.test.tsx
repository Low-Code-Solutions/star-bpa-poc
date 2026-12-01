import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ListTable } from './ListTable';

describe('ListTable row action (BPA-133)', () => {
  it('draws the row action in the last column and leaves it empty for a row with none', () => {
    render(
      <ListTable
        label="Rows"
        columns={['A']}
        rows={[
          { key: '1', cells: ['one'], action: <a href="/x">View</a> },
          { key: '2', cells: ['two'] },
        ]}
        empty="Nothing"
      />,
    );
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]).getByRole('link', { name: 'View' })).toBeInTheDocument();
    expect(within(rows[2]).queryByRole('link')).not.toBeInTheDocument();
    expect(within(rows[1]).getAllByRole('cell')).toHaveLength(2);
  });
});
