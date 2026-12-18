import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@tests/test-utils';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@/services/apiClient';
import { ScheduleWorkPack } from './ScheduleWorkPack';

// BPA-146 CP4 (plan intent/BPA-124-portal-ui-and-navigation/plans/BPA-146.md, rows E4 to E11): the Schedule Work Pack task screen matches docs/ui-prototype: block titles, the live "Checks" (Work Pack released,
// Dates valid, Date to complete), "Schedule" and "Cancel", and the hand-off "<WP> scheduled from <date>. Next step: Production Team.". The lead-time check of the prototype is not drawn: the lead time is backend
// configuration (D9) and no read gives it; the save step still refuses a start before it. The Story's messages stay (C-Q).
const TASK = '2251799813691986';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(returned: string[] = []) {
  const bodies: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === `/api/v1/tasks/${TASK}`) {
        return json(200, {
          key: TASK,
          name: 'Schedule Work Pack',
          elementId: 'UserTask_ScheduleWorkPack',
          processInstanceKey: '1',
          workpackNumber: 'WP-000457',
          creationDate: '2026-10-21T06:00:00Z',
          variables: {
            activityRef: 'A-2201',
            drawingRef: 'DWG-118',
            departmentRef: 'Fabrication',
            completionDate: '2026-11-06',
            ...(returned.length ? { plannedStartDate: '2026-10-22', plannedEndDate: '2026-10-25' } : {}),
          },
          validationMessages: returned,
        });
      }
      if (path === '/api/v1/activities') {
        return json(200, [
          {
            activityRef: 'A-2201',
            activityName: 'Synthetic piping module M-01',
            wbsRef: '11031',
            baselineStart: '2026-11-01',
            baselineEnd: '2026-11-30',
          },
        ]);
      }
      if (path === '/api/v1/workpacks/WP-000457/look-ahead') {
        return json(200, {
          workpackNumber: 'WP-000457',
          drawingRef: 'DWG-118',
          shopDrgMarkPlanDate: '2026-11-03',
          assemblyPlanDate: '2026-11-10',
          weldMapPlanDate: '2026-11-05',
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

async function open(returned: string[] = []) {
  const bodies = stub(returned);
  const onDone = vi.fn();
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<ScheduleWorkPack api={apiClient()} taskKey={TASK} onDone={onDone} onClose={onClose} />);
  await screen.findAllByText('WP-000457');
  await screen.findByText('03-Nov-2026'); // the Look-Ahead dates have loaded
  return { user, onDone, onClose, bodies };
}

const enter = (start: string, end: string) => {
  fireEvent.change(screen.getByLabelText('Planned start'), { target: { value: start } });
  fireEvent.change(screen.getByLabelText('Planned end'), { target: { value: end } });
};
const item = (label: string) =>
  within(screen.getByRole('complementary', { name: 'Checks' }))
    .getByText(label)
    .closest('li');
const state = (label: string) => item(label)?.getAttribute('data-state');

describe('BPA-146 Schedule Work Pack matches the prototype', () => {
  beforeEach(() => {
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
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.trim())).toEqual([
      'Look-Ahead plan',
      'Schedule',
      'Work Pack',
      'Project and activity',
    ]);
  });

  it('BPA146_theChecksStartWithTheWorkPackReleasedAndNoDates', async () => {
    await open();
    const aside = screen.getByRole('complementary', { name: 'Checks' });
    expect(
      within(aside)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('strong')?.textContent),
    ).toEqual(['Work Pack released', 'Lead time', 'Dates valid', 'Project baseline', 'Date to complete']); // BPA-148: Lead time added as the prototype; Project baseline added 17 Dec 2026 (changed on purpose)
    expect(state('Work Pack released')).toBe('pass');
    expect(state('Dates valid')).toBe('fail');
    expect(state('Date to complete')).toBe('fail');
  });

  it('BPA146_theChecksFollowTheDatesEntered', async () => {
    await open();
    enter('2026-11-04', '2026-11-03');
    expect(state('Dates valid')).toBe('fail'); // the end is before the start
    enter('2026-11-04', '2026-11-04');
    expect(state('Dates valid')).toBe('pass'); // the same day is valid
    expect(state('Date to complete')).toBe('pass');
    enter('2026-11-04', '2026-11-06');
    expect(state('Date to complete')).toBe('pass'); // the end on the date to complete passes
    enter('2026-11-04', '2026-11-07');
    expect(state('Date to complete')).toBe('warn'); // after it: a warning, not a block
  });

  it('BPA148_datesOutsideTheProjectBaselineFailTheCheckAndBlockTheSchedule', async () => {
    // the baseline of A-2201 is 01 to 30 Nov 2026 (ASSUMPTION, 17 Dec 2026): the save step refuses with the same texts
    const { user, onDone, bodies } = await open();
    await screen.findByText(/Inside 01-Nov-2026 to 30-Nov-2026|The activity has no baseline/);
    enter('2026-11-04', '2026-11-06');
    await waitFor(() => expect(state('Project baseline')).toBe('pass'));
    expect(screen.getByLabelText('Planned start')).toHaveAttribute('min', '2026-11-01');
    expect(screen.getByLabelText('Planned end')).toHaveAttribute('max', '2026-11-30');
    enter('2026-10-30', '2026-11-06');
    expect(state('Project baseline')).toBe('fail');
    expect(item('Project baseline')?.textContent).toContain('Date cannot be before the project baseline start (01 Nov 2026)');
    enter('2026-11-04', '2026-12-02');
    expect(item('Project baseline')?.textContent).toContain('Date cannot be after the project baseline end (30 Nov 2026)');
    await user.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(bodies).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
    expect(
      await screen.findByText('Date cannot be after the project baseline end (30 Nov 2026)', {
        selector: '[role="alert"] *, [role="alert"]',
      }),
    ).toBeInTheDocument();
  });

  it('BPA146_aReturnedTaskShowsTheSaveStepsMessageInTheDatesValidCheckUntilADateChanges', async () => {
    // the lead time (7 days) is backend configuration with no read, so the screen cannot know it; the save step's own text is shown where the check is (Ahsan, 3 Dec 2026)
    await open(['Date cannot be earlier than 28-Oct-2026']);
    expect(screen.getByLabelText('Planned start')).toHaveValue('2026-10-22');
    expect(state('Dates valid')).toBe('fail');
    expect(item('Dates valid')?.textContent).toContain('Date cannot be earlier than 28-Oct-2026');
    enter('2026-10-30', '2026-11-02');
    expect(state('Dates valid')).toBe('pass');
    expect(item('Dates valid')?.textContent).not.toContain('Date cannot be earlier than');
  });

  it('BPA146_theButtonsAreScheduleAndCancel', async () => {
    const { user, onClose } = await open();
    expect(screen.queryByRole('button', { name: 'Complete task' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Schedule' })).toHaveClass('button--primary');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('BPA146_schedulingHandsOffToTheProductionTeam', async () => {
    const { user, onDone, bodies } = await open();
    enter('2026-11-04', '2026-11-06');
    await user.click(screen.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('WP-000457 scheduled from 04-Nov-2026. Next step: Production Team.'));
    expect(bodies).toEqual([{ variables: { plannedStartDate: '2026-11-04', plannedEndDate: '2026-11-06' } }]);
  });

  it('BPA146_aMissingDateBlocksTheScheduleWithTheStoryMessage', async () => {
    const { user, onDone } = await open();
    await user.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(within(screen.getByRole('alert')).getByText('Planned start is required')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });
});
