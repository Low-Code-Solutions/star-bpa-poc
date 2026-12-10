import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@tests/test-utils';
import { ProjectPicker } from './ProjectPicker';

const ALL = Array.from({ length: 123 }, (_, i) => `FC-2026-${String(i + 1).padStart(3, '0')}`);

describe('ProjectPicker with many projects', () => {
  it('lists every project inside one scrolling list', async () => {
    const user = userEvent.setup();
    render(<ProjectPicker options={ALL} selected={ALL} onChange={() => undefined} />);
    await user.click(screen.getByRole('button', { name: /Projects: All \(123\)/ }));
    const dialog = screen.getByRole('dialog', { name: 'Projects' });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(123);
    expect(dialog.querySelectorAll('.project-picker__list > .project-picker__row')).toHaveLength(123);
  });
});
