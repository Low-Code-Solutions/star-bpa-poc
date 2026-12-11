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
        case '/api/v1/workpacks/WP-000457/release-context':
          return json(200, {
            workpackNumber: 'WP-000457',
            projectName: 'Subsea skid 006',
            cbsCode: '2310',
            drawingRef: 'DWG-118',
            revisions: [{ revision: 'A', status: 'IFC', registeredAt: '2026-10-20', countsForRelease: true }],
            reservations: [{ materialRef: 'MAT-PIPE-06', traceabilityNumber: 'TR-5531' }],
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
  await screen.findByRole('table', { name: 'Drawing revisions' });
  return { user, onDone, onClose };
}

// BPA-148: the Draft is read only; "Correct Draft" opens the editable form of BPA-8 and BPA-23.
async function openCorrecting() {
  const opened = await open();
  await opened.user.click(screen.getByRole('button', { name: 'Correct Draft' }));
  await screen.findByDisplayValue('150');
  return opened;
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

  it('BPA148_aPassingDraftShowsNoReleaseCheckBanner', async () => {
    await open();
    expect(screen.queryByRole('region', { name: 'Release checks' })).toBeNull();
  });

  it('BPA148_failedChecksAreDrawnInTheReturnedBannerStyle', async () => {
    stub();
    const base = globalThis.fetch as unknown as (i: Request) => Promise<Response>;
    vi.stubGlobal('fetch', async (input: Request) =>
      new URL(input.url).pathname.endsWith('/release-context')
        ? json(200, {
            workpackNumber: 'WP-000457',
            projectName: 'P',
            cbsCode: '2310',
            drawingRef: 'DWG-118',
            revisions: [{ revision: 'A', status: 'IFA', registeredAt: '2026-10-20', countsForRelease: false }],
            reservations: [],
          })
        : base(input),
    );
    render(<ConfirmWorkPack api={apiClient()} taskKey={TASK} onDone={vi.fn()} onClose={vi.fn()} />);
    const banner = await screen.findByRole('region', { name: 'Release checks' });
    expect(within(banner).getByText('Materials are not reserved for this Workpack')).toBeInTheDocument();
    expect(within(banner).getByText('Drawing is not approved (IFC or As-Built required)')).toBeInTheDocument();
  });

  it('BPA146_theScreenIsCalledConfirmWorkPack', async () => {
    await open();
    expect(screen.getByRole('form', { name: 'Confirm Work Pack' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Confirm Work Pack' })).toBeInTheDocument();
  });

  // Changed on purpose (BPA-148, Ahsan, 11 Dec 2026): the screen is the prototype's: the Draft read only in five blocks, with the release Checks from the D365 context.
  it('BPA148_theBlocksHaveThePrototypeTitlesAndTheReleaseChecksShow', async () => {
    await open();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.trim())).toEqual([
      'Work Pack',
      'Project and activity · read only from D365 F&O',
      'Drawing revisions · read only from D365 Document Control',
      'Materials and reservations · read only from D365 F&O',
      'Estimate by phase',
    ]);
  });

  it('BPA148_theChecksSayMaterialsReservedAndDrawingApproved', async () => {
    await open();
    const aside = within(screen.getByRole('complementary', { name: 'Checks' }));
    expect(aside.getByText('Materials reserved').closest('li')).toHaveAttribute('data-state', 'pass');
    expect(aside.getByText('All 1 materials reserved for the drawing')).toBeInTheDocument();
    expect(aside.getByText('Drawing approved').closest('li')).toHaveAttribute('data-state', 'pass');
    expect(aside.getByText(/DWG-118 Rev A is IFC \(latest revision\)/)).toBeInTheDocument();
    const materials = within(screen.getByRole('table', { name: 'Materials and reservations' }));
    expect(materials.getByText('TR-5531')).toBeInTheDocument();
    expect(screen.getByText('WP-000457 · Subsea skid 006')).toBeInTheDocument();
  });

  it('BPA146_theButtonsAreConfirmWorkPackCorrectDraftAndCancel', async () => {
    const { user, onClose } = await open();
    expect(screen.queryByRole('button', { name: 'Complete task' })).not.toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Confirm Work Pack' });
    expect(confirm).toHaveClass('button--primary');
    expect(confirm).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Correct Draft' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('BPA146_confirmingHandsOffToTheProjectEngineer', async () => {
    const { user, onDone } = await open();
    await user.click(screen.getByRole('button', { name: 'Confirm Work Pack' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('WorkPack Created Successfully'));
  });

  it('BPA146_aBlockedConfirmationHandsOffNothing', async () => {
    const { user, onDone } = await openCorrecting();
    await user.clear(screen.getByLabelText('Man hours 1'));
    await user.click(screen.getByRole('button', { name: 'Confirm Work Pack' }));
    expect(within(screen.getByRole('alert')).getByText('Assign Manhour to each phase')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });
});
