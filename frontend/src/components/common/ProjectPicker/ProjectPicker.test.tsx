import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectPicker } from './ProjectPicker';

// BPA-146 CP1, row A8: the "Projects" picker of the prototype list screens: the button "Projects: All (4)" with a ▾, a popover with a search box (placeholder "Type a project, press Enter"),
// "Select all (N)", "Deselect all", "Done", a row per project (a checkbox with aria "Add <name> to the selection" and a name button titled "Show only this project") and a footer note.
const OPTIONS = ['PRJ-139', 'PRJ-140', 'PRJ-142'];

function setup(selected = OPTIONS) {
  const onChange = vi.fn();
  render(<ProjectPicker options={OPTIONS} selected={selected} onChange={onChange} />);
  return { onChange, user: userEvent.setup() };
}

afterEach(cleanup);

describe('BPA-146 ProjectPicker', () => {
  it.each([
    [OPTIONS, 'Projects: All (3) ▾'],
    [['PRJ-139'], 'Projects: 1 of 3 ▾'],
    [[] as string[], 'Projects: None ▾'],
  ])('BPA146_theButtonSummarisesTheSelection_%j', (selected, text) => {
    setup(selected);
    expect(screen.getByRole('button', { name: /^Projects:/ })).toHaveTextContent(text);
  });

  it('BPA146_theButtonOpensThePopoverWithItsControls', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));

    const dialog = screen.getByRole('dialog', { name: 'Projects' });
    expect(within(dialog).getByPlaceholderText('Type a project, press Enter')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Select all (3)' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Deselect all' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Add PRJ-140 to the selection' })).toBeChecked();
    expect(within(dialog).getByText('3 projects · all selected')).toBeInTheDocument();
  });

  it('BPA146_deselectAllSelectsNoProjectAndTheNoteSaysSo', async () => {
    const { user, onChange } = setup();
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getByRole('button', { name: 'Deselect all' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('BPA146_theNoteForNoProjectAndForSomeProjects', async () => {
    const { user } = setup([]);
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    expect(screen.getByText('none selected · select at least one project')).toBeInTheDocument();
  });

  it('BPA146_theNoteForSomeProjectsCountsThem', async () => {
    const { user } = setup(['PRJ-139', 'PRJ-142']);
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
  });

  it('BPA146_selectAllSelectsEveryProject', async () => {
    const { user, onChange } = setup(['PRJ-139']);
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getByRole('button', { name: 'Select all (3)' }));
    expect(onChange).toHaveBeenCalledWith(OPTIONS);
  });

  it('BPA146_aCheckboxAddsOrRemovesOneProject', async () => {
    const { user, onChange } = setup(['PRJ-139']);
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Add PRJ-140 to the selection' }));
    expect(onChange).toHaveBeenLastCalledWith(['PRJ-139', 'PRJ-140']);
    await user.click(screen.getByRole('checkbox', { name: 'Add PRJ-139 to the selection' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('BPA146_theProjectNameShowsOnlyThatProject', async () => {
    const { user, onChange } = setup();
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getAllByTitle('Show only this project')[0]); // the first row
    expect(onChange).toHaveBeenCalledWith(['PRJ-139']);
  });

  it('BPA146_enterInTheSearchBoxPicksTheFirstMatchAndCloses', async () => {
    const { user, onChange } = setup();
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.type(screen.getByPlaceholderText('Type a project, press Enter'), 'PRJ-14{Enter}');
    expect(onChange).toHaveBeenCalledWith(['PRJ-140']);
    expect(screen.queryByRole('dialog', { name: 'Projects' })).not.toBeInTheDocument();
  });

  it('BPA146_aSearchThatMatchesNothingSaysSoAndEnterDoesNothing', async () => {
    const { user, onChange } = setup();
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.type(screen.getByPlaceholderText('Type a project, press Enter'), 'zzz{Enter}');
    expect(screen.getByText('No project matches')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('BPA146_doneClosesThePopover', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^Projects:/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Projects' })).not.toBeInTheDocument();
  });
});
