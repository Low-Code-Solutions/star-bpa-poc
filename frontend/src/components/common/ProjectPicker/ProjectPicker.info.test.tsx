import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectPicker } from './ProjectPicker';

// BPA-148 (Ahsan, 14 Dec 2026): the picker as the prototype draws it: "ref name" and the stage in a row, the quick chips (All projects, In Progress only, Behind plan) and a hint.
const OPTIONS = ['FC-2026-001', 'FC-2026-003', 'FC-2026-006'];
const INFO = {
  'FC-2026-001': { name: 'Deck module 001', stage: 'In Progress', health: 'On plan' },
  'FC-2026-003': { name: 'Subsea skid 003', stage: 'Planning', health: 'Behind plan' },
  'FC-2026-006': { name: 'Topside module 006', stage: 'In Progress', health: 'Behind plan' },
};

afterEach(cleanup);

async function open() {
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<ProjectPicker options={OPTIONS} selected={OPTIONS} onChange={onChange} info={INFO} />);
  await user.click(screen.getByRole('button', { name: /^Projects:/ }));
  return { onChange, user };
}

describe('BPA148 ProjectPicker info', () => {
  it('BPA148_aRowShowsTheNameAndTheStage', async () => {
    await open();
    expect(screen.getByText('FC-2026-001 Deck module 001')).toBeInTheDocument();
    expect(screen.getAllByText('In Progress')).toHaveLength(2);
    expect(screen.getByText('Click a name to see only that project · tick boxes to compare several')).toBeInTheDocument();
  });

  it('BPA148_theChipsPickTheProjectsInProgressOrBehindPlan', async () => {
    const { user, onChange } = await open();
    await user.click(screen.getByRole('button', { name: 'In Progress only' }));
    expect(onChange).toHaveBeenLastCalledWith(['FC-2026-001', 'FC-2026-006']);
    await user.click(screen.getByRole('button', { name: 'Behind plan' }));
    expect(onChange).toHaveBeenLastCalledWith(['FC-2026-003', 'FC-2026-006']);
    await user.click(screen.getByRole('button', { name: 'All projects' }));
    expect(onChange).toHaveBeenLastCalledWith(OPTIONS);
  });

  it('BPA148_theSearchMatchesTheName', async () => {
    const { user } = await open();
    await user.type(screen.getByPlaceholderText('Type a project, press Enter'), 'subsea');
    expect(screen.getByText('FC-2026-003 Subsea skid 003')).toBeInTheDocument();
    expect(screen.queryByText('FC-2026-001 Deck module 001')).not.toBeInTheDocument();
  });

  it('BPA148_noChipsWhenNoStageIsKnown', async () => {
    const user = userEvent.setup();
    render(<ProjectPicker options={OPTIONS} selected={OPTIONS} onChange={() => undefined} />);
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    expect(screen.queryByRole('button', { name: 'In Progress only' })).not.toBeInTheDocument();
  });
});
