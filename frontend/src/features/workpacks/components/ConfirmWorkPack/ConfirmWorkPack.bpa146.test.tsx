import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { ConfirmWorkPack } from './ConfirmWorkPack';

// BPA-146 CP3 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows C1 to C9): Confirm Work Pack matches docs/ui-prototype where the build has the facts: the title "Confirm Work Pack",
// the blocks with the prototype's titles, "Confirm Work Pack" and "Cancel", and the hand-off "<WP> confirmed. Next step: Project Engineer.". The editable form stays (BPA-8, D51, C-C); the two release
// checks and the D365 tables (drawing revisions, material reservations) have no read in the backend, so they are not drawn (a proposed read, said in the plan); the button stays enabled.
const TASK = '2251799813690140';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      switch (path) {
        case `/api/v1/tasks/${TASK}`:
          return json(200, {
            key: TASK,
            name: 'Confirm Workpack',
            elementId: 'UserTask_ConfirmWorkPack',
            processInstanceKey: '1',
            workpackNumber: 'WP-000457',
            creationDate: '2026-10-21T06:00:00Z',
            variables: {
              activityRef: 'A-2201',
              drawingRef: 'DWG-118',
              departmentRef: 'Fabrication',
              completionDate: '2026-11-06',
              phases: [{ phase: 'Cutting', manhours: 150 }],
              materials: [{ id: 'line-pipe', materialRef: 'MAT-PIPE-06', phase: 'Cutting' }],
            },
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

async function open() {
  stub();
  const onDone = vi.fn();
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<ConfirmWorkPack api={apiClient()} taskKey={TASK} onDone={onDone} onClose={onClose} />);
  await screen.findByDisplayValue('150');
  await screen.findByRole('option', { name: /MAT-PIPE-06/ });
  return { user, onDone, onClose };
}

describe('BPA-146 Confirm Work Pack matches the prototype', () => {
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

  it('BPA146_theScreenIsCalledConfirmWorkPack', async () => {
    await open();
    expect(screen.getByRole('form', { name: 'Confirm Work Pack' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Confirm Work Pack' })).toBeInTheDocument();
  });

  it('BPA146_theBlocksHaveThePrototypeTitlesAndNoChecksAreInvented', async () => {
    await open();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Work Pack',
      'Activity · read only from D365 F&O',
      'Estimate by phase (man-hours)',
      'Materials (one phase per material)',
    ]);
    expect(screen.queryByRole('complementary', { name: 'Checks' })).not.toBeInTheDocument();
  });

  it('BPA146_theButtonsAreConfirmWorkPackAndCancel', async () => {
    const { user, onClose } = await open();
    expect(screen.queryByRole('button', { name: 'Complete task' })).not.toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Confirm Work Pack' });
    expect(confirm).toHaveClass('button--primary');
    expect(confirm).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('BPA146_confirmingHandsOffToTheProjectEngineer', async () => {
    const { user, onDone } = await open();
    await user.click(screen.getByRole('button', { name: 'Confirm Work Pack' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('WP-000457 confirmed. Next step: Project Engineer.'));
  });

  it('BPA146_aBlockedConfirmationHandsOffNothing', async () => {
    const { user, onDone } = await open();
    await user.clear(screen.getByLabelText('Man hours 1'));
    await user.click(screen.getByRole('button', { name: 'Confirm Work Pack' }));
    expect(within(screen.getByRole('alert')).getByText('Assign Manhour to each phase')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });
});
