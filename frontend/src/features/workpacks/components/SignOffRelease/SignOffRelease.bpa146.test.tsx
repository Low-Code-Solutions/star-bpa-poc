import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { SignOffRelease } from './SignOffRelease';

// BPA-146 CP3 (rows D1 to D6): Sign off Work Pack release matches docs/ui-prototype: the title "Sign off Work Pack release", the block "Work Pack", three buttons (Sign off release, Decline, Cancel), the
// reason always shown, and the hand-offs of the prototype. The same process variable goes (signOffDecision; BPA-9, C-D); a decline still needs a reason, in the Story's words ("Reason is required").
const TASK = '2251799813691000';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub() {
  const bodies: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === `/api/v1/tasks/${TASK}`) {
        return json(200, {
          key: TASK,
          name: 'Sign off release',
          elementId: 'UserTask_SignOffRelease',
          processInstanceKey: '1',
          workpackNumber: 'WP-000457',
          creationDate: '2026-10-21T06:00:00Z',
          variables: {
            activityRef: 'A-2201',
            drawingRef: 'DWG-118',
            departmentRef: 'Fabrication',
            completionDate: '2026-11-06',
            phases: [{ phase: 'Cutting', manhours: 150 }],
            materials: [{ materialRef: 'MAT-PIPE-06', phase: 'Cutting' }],
          },
          validationMessages: [],
        });
      }
      if (path === `/api/v1/tasks/${TASK}/complete`) {
        bodies.push(await input.clone().json());
        return new Response(null, { status: 204 });
      }
      return json(404, {});
    }),
  );
  return bodies;
}

async function open() {
  const bodies = stub();
  const onDone = vi.fn();
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<SignOffRelease api={apiClient()} taskKey={TASK} onDone={onDone} onClose={onClose} />);
  await screen.findByDisplayValue('WP-000457');
  return { user, onDone, onClose, bodies };
}

describe('BPA-146 Sign off Work Pack release matches the prototype', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA146_theScreenIsCalledSignOffWorkPackRelease', async () => {
    await open();
    expect(screen.getByRole('form', { name: 'Sign off Work Pack release' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Work Pack' })).toBeInTheDocument();
  });

  it('BPA146_thereAreThreeButtonsAndNoRadios', async () => {
    const { user, onClose } = await open();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Complete task' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign off release' })).toHaveClass('button--primary');
    expect(screen.getByRole('button', { name: 'Decline' })).toHaveClass('button--warn');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('BPA146_theReasonIsAlwaysShownWithThePrototypeLabel', async () => {
    await open();
    expect(screen.getByLabelText('Reason (required to return or reject)')).toBeInTheDocument();
  });

  it('BPA146_signOffReleaseSendsApprovedAndHandsOffToTheProductionPlanner', async () => {
    const { user, onDone, bodies } = await open();
    await user.type(screen.getByLabelText('Reason (required to return or reject)'), 'a note that is not sent');
    await user.click(screen.getByRole('button', { name: 'Sign off release' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('WP-000457 released. Next step: Production Planner.'));
    expect(bodies).toEqual([{ variables: { signOffDecision: 'Approved' } }]);
  });

  it('BPA146_declineSendsDeclinedWithTheReasonAndHandsBackToTheAnalyst', async () => {
    const { user, onDone, bodies } = await open();
    await user.type(screen.getByLabelText('Reason (required to return or reject)'), 'Wrong drawing revision');
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith(
        'WP-000457 sign-off declined; back to the Time & Method Analyst. Reason: Wrong drawing revision. Next step: Time & Method Analyst.',
      ),
    );
    expect(bodies).toEqual([{ variables: { signOffDecision: 'Declined', declineReason: 'Wrong drawing revision' } }]);
  });

  it('BPA146_declineWithoutAReasonIsBlockedAndAReasonOfSpacesIsNoReason', async () => {
    const { user, onDone, bodies } = await open();
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    expect(within(screen.getByRole('alert')).getByText('Reason is required')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Reason (required to return or reject)'), '   ');
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    expect(within(screen.getByRole('alert')).getByText('Reason is required')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    expect(bodies).toEqual([]);
  });

  it('BPA146_aOneCharacterReasonDeclines', async () => {
    const { user, bodies } = await open();
    await user.type(screen.getByLabelText('Reason (required to return or reject)'), 'x');
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
  });
});
