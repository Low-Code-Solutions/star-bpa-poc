import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { CreateWorkPack } from './CreateWorkPack';

// BPA-146 CP2 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows B1 to B21): the Create Work Pack screen matches docs/ui-prototype: block titles, the empty text of the activity
// block, the "Checks" aside (live), "Save as Draft" and "Cancel". The Story's fields and messages stay (C-L, C-Q): activity driven form, the Stories' labels. Not built: Discipline select (no variable,
// Khitaba decides), the helper "Choose project and discipline first" (it needs the Discipline), a default Department (the Story says it is required).
const TASK = '2251799813685612';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(projectRef = 'PRJ-139') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      switch (path) {
        case `/api/v1/tasks/${TASK}`:
          return json(200, {
            key: TASK,
            name: 'Create Work Pack',
            elementId: 'UserTask_CreateWorkPack',
            processInstanceKey: '1',
            creationDate: '2026-10-21T06:00:00Z',
            variables: projectRef ? { projectRef } : {},
            validationMessages: [],
          });
        case '/api/v1/business-date':
          return json(200, { date: '2026-10-21', zone: 'Asia/Riyadh' });
        case '/api/v1/activities':
          return json(200, [
            {
              activityRef: 'A-2201',
              activityName: 'Synthetic piping module M-01',
              wbsRef: '11031',
              projectRef: 'PRJ-139',
              jobCodeRef: 'JC-139',
            },
          ]);
        case '/api/v1/drawings':
          return json(200, [{ drawingRef: 'DWG-118', title: 'Synthetic drawing 118' }]);
        case '/api/v1/materials':
          return json(200, [{ materialRef: 'MAT-PIPE-06', description: 'Synthetic pipe 6 inch' }]);
        case '/api/v1/departments':
          return json(200, [{ departmentRef: 'Fabrication', name: 'Synthetic Fabrication Department' }]);
        case `/api/v1/tasks/${TASK}/complete`:
          return new Response(null, { status: 204 });
        default:
          return json(404, {});
      }
    }),
  );
}

async function open(onClose = vi.fn(), projectRef = 'PRJ-139') {
  stub(projectRef);
  const user = userEvent.setup();
  render(<CreateWorkPack api={apiClient()} taskKey={TASK} onDone={vi.fn()} onClose={onClose} />);
  await screen.findByRole('option', { name: /A-2201/ });
  await screen.findByRole('option', { name: /Fabrication/ });
  return { user, onClose };
}

const item = (label: string) =>
  within(screen.getByRole('complementary', { name: 'Checks' }))
    .getByText(label)
    .closest('li');
const state = (label: string) => item(label)?.getAttribute('data-state');
const detail = (label: string) => item(label)?.textContent ?? '';

describe('BPA-146 Create Work Pack matches the prototype', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-123';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-21T06:00:00Z'));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('BPA146_theBlocksHaveThePrototypeTitles', async () => {
    await open();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual([
      'Work Pack',
      'Activity · read only from D365 F&O',
      'Estimate by phase (man-hours)',
      'Materials (one phase per material)',
    ]);
  });

  it('BPA146_theActivityBlockSaysWhatToDoBeforeAnActivityIsChosen', async () => {
    const { user } = await open();
    expect(screen.getByText('Choose an activity to see its project, Job Code, WBS, FAC and baseline')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Project activity'), 'A-2201');
    expect(screen.queryByText('Choose an activity to see its project, Job Code, WBS, FAC and baseline')).not.toBeInTheDocument();
  });

  it('BPA146_theChecksAsideListsFiveChecksAndStartsWithTheProjectOnly', async () => {
    await open();
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(within(aside).getByRole('heading', { name: 'Checks' })).toBeInTheDocument();
    expect(
      within(aside)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('strong')?.textContent),
    ).toEqual(['Assigned project', 'Activity and drawing', 'Materials', 'Man hours', 'Date to complete']);
    expect(state('Assigned project')).toBe('pass');
    expect(detail('Assigned project')).toContain('PRJ-139');
    for (const label of ['Activity and drawing', 'Materials', 'Man hours', 'Date to complete']) {
      expect(state(label)).toBe('fail');
    }
  });

  it('BPA146_theChecksTurnPassAsTheFormIsFilled', async () => {
    const { user } = await open();
    await user.selectOptions(screen.getByLabelText('Project activity'), 'A-2201');
    expect(state('Activity and drawing')).toBe('fail');
    await user.selectOptions(screen.getByLabelText('Drawing'), 'DWG-118');
    expect(state('Activity and drawing')).toBe('pass');

    await user.click(screen.getByRole('button', { name: 'Add phase' }));
    await user.selectOptions(screen.getByLabelText('Phase 1'), 'Cutting');
    expect(state('Man hours')).toBe('fail');
    await user.type(screen.getByLabelText('Man hours 1'), '150');
    expect(state('Man hours')).toBe('pass');
    expect(detail('Man hours')).toContain('150');

    await user.click(screen.getByRole('button', { name: 'Add material' }));
    expect(state('Materials')).toBe('fail');
    await user.selectOptions(screen.getByLabelText('Material 1'), 'MAT-PIPE-06');
    await user.selectOptions(screen.getByLabelText('Material 1 phase'), 'Cutting');
    expect(state('Materials')).toBe('pass');

    fireEvent.change(screen.getByLabelText('Date to complete'), { target: { value: '2026-10-20' } });
    expect(state('Date to complete')).toBe('fail'); // before today (the business date)
    fireEvent.change(screen.getByLabelText('Date to complete'), { target: { value: '2026-10-21' } });
    expect(state('Date to complete')).toBe('pass'); // today is allowed
  });

  it('BPA146_aManHourOfZeroOrMoreThanTwoDecimalsFailsTheManHoursCheck', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Add phase' }));
    await user.selectOptions(screen.getByLabelText('Phase 1'), 'Cutting');
    await user.type(screen.getByLabelText('Man hours 1'), '0');
    expect(state('Man hours')).toBe('fail');
    await user.clear(screen.getByLabelText('Man hours 1'));
    await user.type(screen.getByLabelText('Man hours 1'), '2.555');
    expect(state('Man hours')).toBe('fail');
  });

  it('BPA146_theButtonsAreSaveAsDraftAndCancel', async () => {
    const { user, onClose } = await open();
    expect(screen.queryByRole('button', { name: 'Complete task' })).not.toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save as Draft' });
    expect(save).toHaveClass('button--primary');
    expect(save).toHaveAttribute('type', 'submit');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('BPA146_saveAsDraftWithAnEmptyFormShowsTheStoryMessages', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Save as Draft' }));
    const items = within(screen.getByRole('alert'))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toContain('Project activity is required');
    expect(items).toContain('At least one material is required');
  });
});
