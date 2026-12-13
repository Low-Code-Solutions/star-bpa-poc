import { useEffect, useMemo, useState, type MutableRefObject } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Icon } from '@/components/common/Icon';
import type { CheckItem } from '@/features/workpacks/components/ChecksAside';
import { useWorkPack } from '@/features/workpacks/hooks/useWorkPack';
import type { Api } from '@/services/apiClient';
import type { DigitalTimesheetLine, TimesheetLines } from '@/types/api';
import { DAILY_HOURS_LIMIT } from '@/utils/constants';
import { daysFrom, showDate } from '@/utils/dates';
import {
  EDITABLE_STATUSES,
  boxMessage,
  hoursOf,
  isOver,
  plain,
  savePlan,
  showHours,
  stepText,
  type BoxState,
  type SaveAction,
} from '../../dayHours';
import { addLine, changeLine, deleteLine, type SaveResult } from '../../services/timesheetService';

const FILL_HOURS = '8';
const UNSAVED = 'Save the hours you entered first';
const EMPTY = '–';

const key = (date: string, timesheetId: string, phase: string) => `${date}|${timesheetId}|${phase}`;
const lineOf = (sheet: TimesheetLines, phase: string, date: string): DigitalTimesheetLine | undefined =>
  sheet.lines.find((l) => l.phase === phase && l.workDate === date && l.status !== 'Rejected');
const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2);

/**
 * BPA-135: the day view of Book daily hours (docs/ui-prototype/03-Personas-all.html, "Hours by Worker and phase"; option A of C15: it sits above BPA-50's week grid, which stays).
 * One row per Worker with initials, name, "Badge No. · position", a − / box / + (0.5 h steps) per phase and a Day total that turns red over 16 h ("of 16 h max" otherwise).
 * Tiles: Total hours, Workers with hours, Phase budget left (the first phase, as the template). "Fill 8 h for everyone" and "Clear all". Typed hours are saved with "Save hours" through the
 * existing line endpoints, one Worker at a time, deletes and decreases first, and each refusal of the backend shows next to its Worker's row. The over-16 h row, a badly formatted box and
 * unsaved hours block "Send to Timekeeper" through `onBlockers`; all of that is display-only, the backend checks every rule again (ADR 0006). The 16 h is a constant (ASSUMPTION), the
 * Worker's leave is in no read, so the boxes of a Worker on leave are not locked (the backend's refusal shows instead: BPA-75). Name and position come from the Work Pack read; the Badge
 * No. stands in when it fails.
 */
export function DayHoursView({
  api,
  workpackNumber,
  board,
  onBlockers,
  date: controlledDate,
  lineDetails,
  actions,
  onChecks,
}: {
  api: Api;
  workpackNumber: string;
  board: TimesheetLines[];
  onBlockers: (messages: string[]) => void;
  /** BPA-148 (Ahsan, 14 Dec 2026): when the screen owns the work date (its "Line details" block), the day view has no date select and no "Save hours" button of its own. */
  date?: string;
  /** the remark and the reported completion % of "Line details", sent with every line this save adds or changes */
  lineDetails?: { remarks: string; completion: string };
  /** the screen's "Save draft" and "Delete Draft lines" buttons call these */
  actions?: MutableRefObject<{ save: () => Promise<void>; deleteDrafts: () => Promise<void> } | null>;
  /** the Checks of the day (Daily limit, Phase budget, Work date, Hour format), for the screen's aside */
  onChecks?: (checks: CheckItem[]) => void;
}) {
  const queryClient = useQueryClient();
  const workPack = useWorkPack(api, workpackNumber);
  const detail = workPack.data && 'detail' in workPack.data ? workPack.data.detail : null;
  const people = useMemo(() => new Map((detail?.workers ?? []).map((w) => [w.badgeNo, w])), [detail]);

  const days = board.length > 0 ? daysFrom(board[0].openWeekStart, board[0].today) : [];
  const [chosen, setChosen] = useState('');
  const controlled = controlledDate !== undefined;
  const date = controlled ? controlledDate : chosen !== '' && days.includes(chosen) ? chosen : (board[0]?.today ?? '');
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [rowMessages, setRowMessages] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);

  const sheets = board.filter((t) => t.submissionStatus !== 'Cancelled');
  /** One column for each phase any Worker has, in the order they first appear (the prototype's column header, "E&I"). */
  const columns = [...new Set(sheets.flatMap((t) => t.phases))];
  const nameOf = (t: TimesheetLines) => people.get(t.employeeRef)?.workerName ?? t.employeeRef;

  /** What a box holds: the typed text if there is one, else the hours of its booked line. */
  const textOf = (t: TimesheetLines, phase: string, d: string) => {
    const typed = edits[key(d, t.timesheetId, phase)];
    if (typed !== undefined) {
      return typed;
    }
    const booked = lineOf(t, phase, d);
    return booked ? plain(booked.hours) : '';
  };
  const lockedOf = (t: TimesheetLines, phase: string, d: string) => {
    const booked = lineOf(t, phase, d);
    return booked !== undefined && !EDITABLE_STATUSES.includes(booked.status) ? booked.status : null;
  };
  const totalOf = (t: TimesheetLines, d: string) => t.phases.reduce((sum, ph) => sum + hoursOf(textOf(t, ph, d)), 0);

  const dayTotal = sheets.reduce((sum, t) => sum + totalOf(t, date), 0);
  const withHours = sheets.filter((t) => totalOf(t, date) > 0).length;

  // "Phase budget left": the first phase's budget (Work Pack read) minus what is booked on its lines (not Rejected) and what is typed and not saved yet. ASSUMPTION how "left" is computed.
  const firstPhase = board[0]?.phases[0];
  const budget = detail?.overview.phases.find((p) => p.phase === firstPhase)?.manhours;
  let left: number | null = null;
  if (budget !== undefined && firstPhase) {
    const booked = board.reduce(
      (sum, t) => sum + t.lines.filter((l) => l.phase === firstPhase && l.status !== 'Rejected').reduce((s, l) => s + l.hours, 0),
      0,
    );
    const unsaved = Object.entries(edits).reduce((sum, [k, text]) => {
      const [d, id, ph] = k.split('|');
      const t = board.find((x) => x.timesheetId === id);
      if (!t || ph !== firstPhase) {
        return sum;
      }
      return sum + hoursOf(text) - (lineOf(t, ph, d)?.hours ?? 0);
    }, 0);
    left = budget - booked - unsaved;
  }

  // What blocks "Send to Timekeeper": a badly formatted box, a Worker over the daily limit (any date with typed hours), unsaved hours.
  const unsavedKeys = Object.keys(edits).filter((k) => {
    const [d, id, ph] = k.split('|');
    const t = board.find((x) => x.timesheetId === id);
    return t !== undefined && hoursOf(edits[k]) !== (lineOf(t, ph, d)?.hours ?? 0);
  });
  const blockers: string[] = [];
  for (const t of sheets) {
    for (const d of new Set([date, ...Object.keys(edits).map((k) => k.split('|')[0])])) {
      for (const ph of t.phases) {
        const bad = boxMessage(textOf(t, ph, d));
        if (bad) {
          blockers.push(`${nameOf(t)}: ${bad}`);
        }
      }
      if (isOver(totalOf(t, d))) {
        blockers.push(`${nameOf(t)} is over ${DAILY_HOURS_LIMIT} h`);
      }
    }
  }
  if (unsavedKeys.length > 0) {
    blockers.push(UNSAVED);
  }
  const blockersKey = JSON.stringify(blockers);
  useEffect(() => {
    onBlockers(JSON.parse(blockersKey) as string[]);
  }, [blockersKey, onBlockers]);
  // When the day view goes away its blockers go with it (the error state must not leave "Send to Timekeeper" blocked).
  useEffect(() => () => onBlockers([]), [onBlockers]);

  const setBox = (t: TimesheetLines, phase: string, text: string) => {
    setEdits((e) => ({ ...e, [key(date, t.timesheetId, phase)]: text }));
    setRowMessages((m) => ({ ...m, [t.timesheetId]: '' }));
  };
  const fill = () => {
    const next: Record<string, string> = {};
    for (const t of sheets) {
      const phase = t.phases[0];
      if (phase && !lockedOf(t, phase, date)) {
        next[key(date, t.timesheetId, phase)] = FILL_HOURS;
      }
    }
    setEdits((e) => ({ ...e, ...next }));
  };
  const clear = () => {
    const next: Record<string, string> = {};
    for (const t of sheets) {
      for (const ph of t.phases) {
        if (!lockedOf(t, ph, date)) {
          next[key(date, t.timesheetId, ph)] = '';
        }
      }
    }
    setEdits((e) => ({ ...e, ...next }));
  };

  async function run(action: SaveAction): Promise<SaveResult> {
    const extra = {
      ...(lineDetails && lineDetails.remarks.trim() !== '' ? { remarks: lineDetails.remarks } : {}),
      ...(lineDetails && lineDetails.completion.trim() !== '' ? { reportedCompletionPct: Number(lineDetails.completion) } : {}),
    };
    if (action.kind === 'add') {
      return addLine(api, action.timesheetId, {
        workDate: action.date,
        phase: action.phase as Parameters<typeof addLine>[2]['phase'],
        hours: action.hours,
        ...extra,
      });
    }
    return action.kind === 'change'
      ? changeLine(api, action.lineId, { hours: action.hours, ...extra })
      : deleteLine(api, action.lineId);
  }

  async function save() {
    setWorking(true);
    const boxes: BoxState[] = [];
    for (const k of Object.keys(edits)) {
      const [d, id, ph] = k.split('|');
      const t = board.find((x) => x.timesheetId === id);
      if (t) {
        const line = lineOf(t, ph, d);
        boxes.push({
          timesheetId: id,
          phase: ph,
          date: d,
          text: edits[k],
          line: line ? { id: line.id, hours: line.hours, status: line.status } : undefined,
        });
      }
    }
    const messages: Record<string, string> = {};
    const saved: string[] = [];
    for (const action of savePlan(boxes)) {
      const result = await run(action);
      if (result.ok) {
        saved.push(key(action.date, action.timesheetId, action.phase));
      } else {
        messages[action.timesheetId] = result.detail ?? `The line could not be saved (${result.status})`;
      }
    }
    // The boxes that saved (or hold what is already booked) are no longer edits; the ones that were refused stay typed.
    setEdits((e) => {
      const next = { ...e };
      for (const k of Object.keys(next)) {
        const [d, id, ph] = k.split('|');
        const t = board.find((x) => x.timesheetId === id);
        const refused = messages[id] !== undefined;
        if (
          saved.includes(k) ||
          (t && !refused && hoursOf(next[k]) === (lineOf(t, ph, d)?.hours ?? 0) && boxMessage(next[k]) === null)
        ) {
          delete next[k];
        }
      }
      return next;
    });
    setRowMessages((m) => ({ ...m, ...messages }));
    await Promise.all([
      ...board.map((t) => queryClient.invalidateQueries({ queryKey: ['timesheet-lines', t.timesheetId] })),
      queryClient.invalidateQueries({ queryKey: ['workpacks', 'detail', workpackNumber] }),
    ]);
    setWorking(false);
  }

  /** "Delete Draft lines": the Draft lines of the work date, all Workers; a booked line of another status stays (the backend refuses it anyway). */
  async function deleteDrafts() {
    setWorking(true);
    const messages: Record<string, string> = {};
    for (const t of sheets) {
      for (const ph of t.phases) {
        const line = lineOf(t, ph, date);
        if (line && line.status === 'Draft') {
          const result = await deleteLine(api, line.id);
          if (!result.ok) {
            messages[t.timesheetId] = result.detail ?? `The line could not be deleted (${result.status})`;
          }
        }
      }
    }
    setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k.split('|')[0] !== date)));
    setRowMessages((m) => ({ ...m, ...messages }));
    await Promise.all(board.map((t) => queryClient.invalidateQueries({ queryKey: ['timesheet-lines', t.timesheetId] })));
    setWorking(false);
  }
  if (actions) {
    actions.current = { save, deleteDrafts };
  }
  useEffect(
    () => () => {
      if (actions) {
        actions.current = null;
      }
    },
    [actions],
  );

  const firstBad = sheets.flatMap((t) => t.phases.map((ph) => boxMessage(textOf(t, ph, date)))).find((m) => m !== null);
  const overNames = sheets.filter((t) => isOver(totalOf(t, date))).map(nameOf);
  const today = board[0]?.today ?? '';
  const weekStart = board[0]?.openWeekStart ?? '';
  const dateOk = date !== '' && date <= today && date >= weekStart;
  const checks: CheckItem[] = [
    {
      label: 'Daily limit',
      state: overNames.length === 0 ? 'pass' : 'fail',
      detail:
        overNames.length === 0 ? `No Worker over ${DAILY_HOURS_LIMIT} h` : `${overNames.join(', ')} over ${DAILY_HOURS_LIMIT} h`,
    },
    {
      label: 'Phase budget',
      state: left === null ? 'pass' : left >= 0 ? 'pass' : 'fail',
      detail:
        left === null || !firstPhase
          ? 'Read from the Work Pack'
          : left >= 0
            ? `${showHours(left)} left in ${firstPhase}`
            : `Over the budget of ${firstPhase} by ${showHours(-left)}`,
    },
    {
      label: 'Work date',
      state: dateOk ? 'pass' : 'fail',
      detail: dateOk ? `${showDate(date)} · open week, not in the future` : 'Pick a day of the open week, not in the future',
    },
    { label: 'Hour format', state: firstBad ? 'fail' : 'pass', detail: firstBad ?? 'Above 0, at most 2 decimals' },
  ];
  const checksKey = JSON.stringify(checks);
  useEffect(() => {
    onChecks?.(JSON.parse(checksKey) as CheckItem[]);
  }, [checksKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-label="Hours by Worker and phase" className="day-hours">
      <h2 className="day-hours__title">
        <span className="day-hours__tile" aria-hidden="true">
          <Icon name="clock" size={20} strokeWidth={1.8} />
        </span>
        Hours by Worker and phase
      </h2>
      <p className="day-hours__note">
        Enter hours per phase, or use + and − in steps of 0.5 h. Or upload the team's hours as Excel or CSV below.
      </p>
      <div className="day-hours__bar">
        {controlled ? null : (
          <label className="day-hours__date">
            Work date
            <select value={date} onChange={(e) => setChosen(e.target.value)}>
              {days.map((d) => (
                <option key={d} value={d}>
                  {showDate(d)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="day-hours__pill" onClick={fill}>
          Fill 8 h for everyone
        </button>
        <button type="button" className="day-hours__pill" onClick={clear}>
          Clear all
        </button>
        {controlled ? null : (
          <button type="button" className="day-hours__save" disabled={working} onClick={() => void save()}>
            Save hours
          </button>
        )}
      </div>
      <div className="day-hours__tiles">
        <div role="group" aria-label="Total hours" className="day-hours__stat">
          <span>Total hours</span>
          <strong>{showHours(dayTotal)}</strong>
          <small>Across all phases</small>
        </div>
        <div role="group" aria-label="Workers with hours" className="day-hours__stat">
          <span>Workers with hours</span>
          <strong>{`${withHours} of ${sheets.length}`}</strong>
          <small>Crew on this Work Pack</small>
        </div>
        <div role="group" aria-label="Phase budget left" className="day-hours__stat">
          <span>Phase budget left</span>
          <strong>{left === null ? EMPTY : showHours(left)}</strong>
          {left !== null && firstPhase ? <small>{`in ${firstPhase}`}</small> : null}
        </div>
      </div>
      <div className="day-hours__rows" style={{ ['--phases' as string]: Math.max(columns.length, 1) }}>
        <div className="crew-head" aria-hidden="true">
          <span>Worker</span>
          {columns.map((ph) => (
            <span key={ph} className="crew-head__phase">
              {ph === 'Engineering' ? 'E&I' : ph}
            </span>
          ))}
          <span className="crew-head__total">Day total</span>
        </div>
        {board.map((t) => {
          const name = nameOf(t);
          const person = people.get(t.employeeRef);
          if (t.submissionStatus === 'Cancelled') {
            return <p key={t.timesheetId} className="day-hours__cancelled">{`${name} · Cancelled`}</p>;
          }
          const total = totalOf(t, date);
          const over = isOver(total);
          const locked = t.phases.map((ph) => lockedOf(t, ph, date)).find((s) => s !== null);
          return (
            <div key={t.timesheetId} role="group" aria-label={name} className={over ? 'crew-row crew-row--over' : 'crew-row'}>
              <div className="crew-row__who">
                <span className="crew-row__ini" aria-hidden="true">
                  {initials(name)}
                </span>
                <span className="crew-row__name">
                  <strong>{name}</strong>
                  <small>{[t.employeeRef, person?.designation ?? person?.role].filter(Boolean).join(' · ')}</small>
                </span>
              </div>
              {columns.map((ph) => {
                if (!t.phases.includes(ph)) {
                  return <div key={ph} className="crew-row__phase" />;
                }
                const lock = lockedOf(t, ph, date);
                const text = textOf(t, ph, date);
                const bad = boxMessage(text) !== null;
                return (
                  <div key={ph} className="crew-row__phase">
                    <span className="crew-row__phase-label">{ph}</span>
                    <div className="crew-row__stepper">
                      <button
                        type="button"
                        aria-label={`Less ${name} ${ph} hours`}
                        disabled={lock !== null}
                        onClick={() => setBox(t, ph, stepText(text, -0.5))}
                      >
                        −
                      </button>
                      <input
                        aria-label={`${name} ${ph} hours`}
                        aria-invalid={bad}
                        inputMode="decimal"
                        className={bad ? 'crew-row__box crew-row__box--bad' : 'crew-row__box'}
                        value={text}
                        disabled={lock !== null}
                        onChange={(e) => setBox(t, ph, e.target.value)}
                      />
                      <button
                        type="button"
                        aria-label={`More ${name} ${ph} hours`}
                        disabled={lock !== null}
                        onClick={() => setBox(t, ph, stepText(text, 0.5))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="crew-row__total">
                <span className="crew-row__sum">{showHours(total)}</span>
                <span className="crew-row__max">{over ? `Over ${DAILY_HOURS_LIMIT} h` : `of ${DAILY_HOURS_LIMIT} h max`}</span>
              </div>
              {locked ? <span className="crew-row__status">{locked}</span> : null}
              {t.phases.map((ph) => boxMessage(textOf(t, ph, date))).find((m) => m !== null) ? (
                <p className="crew-row__message">
                  {t.phases.map((ph) => boxMessage(textOf(t, ph, date))).find((m) => m !== null)}
                </p>
              ) : null}
              {rowMessages[t.timesheetId] ? (
                <p role="alert" className="crew-row__alert">
                  {rowMessages[t.timesheetId]}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
