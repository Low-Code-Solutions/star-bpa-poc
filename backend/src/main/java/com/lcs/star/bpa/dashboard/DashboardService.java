package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.adapter.CamundaTaskClient;
import com.lcs.star.bpa.api.generated.model.DashboardWorkOpenTasksInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkReadiness;
import com.lcs.star.bpa.api.generated.model.DashboardWorkSignals;
import com.lcs.star.bpa.api.generated.model.DashboardWorkSignalsCbsInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkSignalsFmsRowsNotReadListInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkSignalsRetractionsInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkSignalsReopenedWeeksInner;
import com.lcs.star.bpa.persistence.ReleaseInputsRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.lcs.star.bpa.api.generated.model.DashboardManHours;
import com.lcs.star.bpa.api.generated.model.DashboardManHoursPhasesInner;
import com.lcs.star.bpa.api.generated.model.DashboardRoleCard;
import com.lcs.star.bpa.api.generated.model.DashboardStatusColumn;
import com.lcs.star.bpa.api.generated.model.DashboardWork;
import com.lcs.star.bpa.api.generated.model.DashboardWorkPackHours;
import com.lcs.star.bpa.api.generated.model.DashboardWorkPackHoursRowsInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkProgress;
import com.lcs.star.bpa.api.generated.model.DashboardWorkTasksPendingInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkTaskRowsInner;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * The figures of the three dashboard reads (BPA-140; contract BPA-138, plan BPA-140 sections 2 and 3.1). Everything is counted from the POC database, scoped to the projects of the
 * user. Cards that no table holds (the Camunda cards) are not made here. The ASSUMPTIONS are named where they apply.
 */
@Service
public class DashboardService {

    private static final List<String> PHASES = List.of("Engineering", "Cutting", "Welding", "Finishing");
    private static final Set<String> PPC = Set.of("time-method-analyst", "production-planner", "ppc-team");
    private static final Set<String> PRODUCTION = Set.of("production-team", "workpack-owner", "supervisor", "timekeeper", "production-supervisor");

    private static final Logger LOG = LoggerFactory.getLogger(DashboardService.class);
    private static final String EPIC1 = "Process_PPC_WorkPackAssignment";

    private final DashboardRepository repository;
    private final Clock clock;
    private final CamundaTaskClient camunda;
    private final ReleaseInputsRepository releaseInputs;

    DashboardService(DashboardRepository repository, Clock clock, CamundaTaskClient camunda, ReleaseInputsRepository releaseInputs) {
        this.repository = repository;
        this.clock = clock;
        this.camunda = camunda;
        this.releaseInputs = releaseInputs;
    }

    /**
     * The Epic 1 cards that only Camunda knows (Confirm Work Pack, Sign off release; the spike of BPA-140): open tasks of the process, counted by element in Java, scoped by the Work Pack's
     * own process_instance_key. A task of an instance with no saved Work Pack has no project and is counted for nobody. If Camunda cannot be asked the cards are left out and the
     * rest of the read is still answered (nothing is faked).
     */
    private List<DashboardRoleCard> camundaCards(List<String> projects, List<DashboardRepository.TaskRow> rows, Set<String> withTask) {
        List<DashboardRoleCard> cards = new ArrayList<>();
        if (projects.isEmpty()) {
            return cards;
        }
        try {
            List<CamundaTaskClient.UserTask> open = camunda.searchOpenAnyGroup(EPIC1).stream()
                    .filter(t -> "UserTask_ConfirmWorkPack".equals(t.elementId()) || "UserTask_SignOffRelease".equals(t.elementId()))
                    .filter(t -> t.processInstanceKey() != null && t.processInstanceKey().matches("\\d+")).toList(); // a task with no key is skipped, not a failure (QA M1)
            Map<Long, String[]> mineByKey = repository.workPacksOfInstances(open.stream().map(t -> Long.parseLong(t.processInstanceKey())).distinct().toList(), projects);
            Set<Long> mine = mineByKey.keySet();
            for (String[] def : new String[][] {{"UserTask_ConfirmWorkPack", "time-method-analyst", "Confirm Work Pack"}, {"UserTask_SignOffRelease", "project-engineer", "Sign off release"}}) {
                List<CamundaTaskClient.UserTask> tasks = open.stream().filter(t -> def[0].equals(t.elementId()) && mine.contains(Long.parseLong(t.processInstanceKey()))).toList();
                Instant oldest = tasks.stream().map(CamundaTaskClient.UserTask::creationDate).filter(java.util.Objects::nonNull).map(d -> d.toInstant()).min(Instant::compareTo).orElse(null);
                card(cards, def[1], def[2], DashboardRoleCard.UnitEnum.WORK_PACKS, new DashboardRepository.Wait(tasks.size(), oldest));
                for (CamundaTaskClient.UserTask t : tasks) {
                    String[] wp = mineByKey.get(Long.parseLong(t.processInstanceKey()));
                    withTask.add(wp[0]);
                    rows.add(new DashboardRepository.TaskRow(wp[1], def[1], def[2], wp[0], t.creationDate() == null ? null : t.creationDate().toInstant()));
                }
            }
        } catch (RuntimeException e) {
            LOG.warn("Dashboard: the open-task cards were left out, Camunda could not be asked: {}", e.toString());
        }
        return cards;
    }

    // --- work ----------------------------------------------------------------------------------------------------------------------

    public DashboardWork work(DashboardRange.Resolved r, Set<String> groups) {
        List<String> projects = r.projects();
        Map<String, Integer> counts = projects.isEmpty() ? Map.of() : repository.workPacksByStatus(projects);
        Map<String, DashboardRepository.Wait> sheets = projects.isEmpty() ? Map.of() : repository.timeSheetsByStage(projects, r.from(), r.to());
        DashboardRepository.Wait awaiting = projects.isEmpty() ? null : repository.awaitingFile(projects);
        DashboardRepository.Wait unscheduled = projects.isEmpty() ? null : repository.releasedNotScheduled(projects);
        // a user with no project gets zero figures (QA M2); a leadership-only user counts only the weeks that hold progress of its projects (BPA-118)
        DashboardRepository.Wait weeks = projects.isEmpty() ? null : com.lcs.star.bpa.config.PersonaSync.isLeadershipOnly(groups) ? repository.weeksWaiting(projects) : repository.weeksWaiting();

        List<DashboardRoleCard> released = new ArrayList<>();
        card(released, "production-team", "Submit Worker assignment", DashboardRoleCard.UnitEnum.WORK_PACKS, awaiting);
        card(released, "production-planner", "Schedule Work Pack", DashboardRoleCard.UnitEnum.WORK_PACKS, unscheduled);
        List<DashboardRoleCard> inProgress = new ArrayList<>();
        card(inProgress, "timekeeper", "Validate hours", DashboardRoleCard.UnitEnum.TIME_SHEETS, sheets.get("Timekeeper"));
        card(inProgress, "production-supervisor", "Approve hours", DashboardRoleCard.UnitEnum.TIME_SHEETS, sheets.get("ProductionSupervisor"));
        card(inProgress, "ppc-team", "Final approval of hours", DashboardRoleCard.UnitEnum.TIME_SHEETS, sheets.get("Ppc"));
        card(inProgress, "project-manager", "Approve the week's progress", DashboardRoleCard.UnitEnum.WEEKS, weeks);

        List<DashboardRepository.TaskRow> camundaRows = new ArrayList<>();
        Set<String> withTask = new java.util.HashSet<>();
        List<DashboardRoleCard> draft = camundaCards(projects, camundaRows, withTask);
        DraftReadiness readiness = readiness(projects, withTask);
        draftCards(draft, readiness);
        List<DashboardStatusColumn> statuses = List.of(
                column(DashboardStatusColumn.StatusEnum.DRAFT, counts.getOrDefault("Draft", 0), draft),
                column(DashboardStatusColumn.StatusEnum.RELEASED, counts.getOrDefault("Released", 0), released),
                column(DashboardStatusColumn.StatusEnum.IN_PROGRESS, counts.getOrDefault("In Progress", 0), inProgress));

        DashboardWork work = new DashboardWork(r.from(), r.to(), statuses, tasksPending(r, groups, counts, sheets, awaiting, unscheduled, weeks));
        work.setProgress(progress(r));
        DashboardWorkReadiness held = new DashboardWorkReadiness(readiness.drafts(), readiness.ready(), readiness.materials(), readiness.drawing(), 0);
        held.setHoursHeld(new com.lcs.star.bpa.api.generated.model.DashboardWorkReadinessHoursHeld(readiness.readyHours(), readiness.materialsHours(), readiness.drawingHours(), java.math.BigDecimal.ZERO));
        work.setReadiness(held);
        work.setSignals(signals(r));
        work.setOpenTasks(openTasks(r));
        work.setTaskRows(taskRows(r, camundaRows));
        return work;
    }

    /**
     * BPA-118 (ASSUMPTION): the Draft Work Packs by what holds their release, using the release check's own two queries (ReleaseInputsRepository), one Work Pack at a time: a POC has a few dozen Drafts.
     * Materials first, then the drawing, as the check reads them; waitingRevision has no source (Q4) and is 0.
     */
    /** What the Draft Work Packs wait for; `readyNoTask` and `blockedNoTask` count the Drafts that have no open Camunda task (a seeded Draft has no process), for the Draft cards. */
    private record DraftReadiness(int drafts, int ready, int materials, int drawing, int readyNoTask, int blockedNoTask,
                                  java.math.BigDecimal readyHours, java.math.BigDecimal materialsHours, java.math.BigDecimal drawingHours) {
    }

    private DraftReadiness readiness(List<String> projects, Set<String> withTask) {
        java.math.BigDecimal readyHours = java.math.BigDecimal.ZERO;
        java.math.BigDecimal materialsHours = java.math.BigDecimal.ZERO;
        java.math.BigDecimal drawingHours = java.math.BigDecimal.ZERO;
        int ready = 0;
        int materials = 0;
        int drawing = 0;
        int readyNoTask = 0;
        int blockedNoTask = 0;
        List<DashboardRepository.DraftWorkPack> drafts = projects.isEmpty() ? List.of() : repository.draftWorkPacks(projects);
        for (DashboardRepository.DraftWorkPack d : drafts) {
            boolean noTask = !withTask.contains(d.number());
            if (!releaseInputs.materialsReserved(d.id())) {
                materials++;
                materialsHours = materialsHours.add(d.hours());
                blockedNoTask += noTask ? 1 : 0;
            } else if (!releaseInputs.drawingApproved(d.id())) {
                drawing++;
                drawingHours = drawingHours.add(d.hours());
                blockedNoTask += noTask ? 1 : 0;
            } else {
                ready++;
                readyHours = readyHours.add(d.hours());
                readyNoTask += noTask ? 1 : 0;
            }
        }
        return new DraftReadiness(drafts.size(), ready, materials, drawing, readyNoTask, blockedNoTask, readyHours, materialsHours, drawingHours);
    }

    /**
     * BPA-148 (ASSUMPTION, Ahsan's choice of 10 Dec 2026): a Draft Work Pack with no open Camunda task (a seeded one has no process) is shown at the role that would hold it: ready to release at the Project Engineer
     * (Sign off release), still waiting for materials or the drawing at the Time & Method Analyst (Confirm Work Pack). A Work Pack that has a real task stays in the Camunda card and is not counted twice.
     */
    private void draftCards(List<DashboardRoleCard> cards, DraftReadiness r) {
        addToCard(cards, "project-engineer", "Sign off release", r.readyNoTask());
        addToCard(cards, "time-method-analyst", "Confirm Work Pack", r.blockedNoTask());
    }

    private void addToCard(List<DashboardRoleCard> cards, String group, String task, int extra) {
        if (extra == 0) {
            return;
        }
        for (int k = 0; k < cards.size(); k++) {
            DashboardRoleCard old = cards.get(k);
            if (group.equals(old.getGroup())) {
                DashboardRoleCard merged = new DashboardRoleCard(group, old.getTask(), old.getCount() + extra, old.getUnit());
                merged.setOldestWaitHours(old.getOldestWaitHours());
                cards.set(k, merged);
                return;
            }
        }
        cards.add(new DashboardRoleCard(group, task, extra, DashboardRoleCard.UnitEnum.WORK_PACKS));
    }

    private DashboardWorkSignals signals(DashboardRange.Resolved r) {
        List<String> projects = r.projects();
        if (projects.isEmpty()) {
            return new DashboardWorkSignals(0, 0, List.of(), List.of());
        }
        List<DashboardWorkSignalsReopenedWeeksInner> reopened = new ArrayList<>();
        for (DashboardRepository.Reopened w : repository.reopenedWeeks(projects)) {
            reopened.add(new DashboardWorkSignalsReopenedWeeksInner(w.weekEnding(), w.by(), java.time.OffsetDateTime.ofInstant(w.at(), java.time.ZoneOffset.UTC), w.reason()));
        }
        LocalDate week = repository.lastLockedWeek(r.to()).orElse(null);
        List<DashboardWorkSignalsCbsInner> cbs = new ArrayList<>();
        for (DashboardRepository.CbsLine c : repository.cbsLines(projects, week)) {
            cbs.add(new DashboardWorkSignalsCbsInner(c.code(), c.budget(), c.actual(), c.earned()));
        }
        DashboardWorkSignals signals = new DashboardWorkSignals(repository.retractionsWaiting(projects), repository.fmsRowsNotRead(projects), reopened, cbs);
        signals.setRetractions(repository.retractions(projects).stream().map(t -> new DashboardWorkSignalsRetractionsInner(t.workpackNumber(), t.projectRef())
                .previousPct(t.previousPct()).reportedPct(t.reportedPct())).toList());
        signals.setFmsRowsNotReadList(repository.fmsRowsNotReadList(projects).stream().map(t -> new DashboardWorkSignalsFmsRowsNotReadListInner(t.workpackNumber(), t.projectRef(), t.outcome())).toList());
        return signals;
    }

    /** BPA-118 review fix: one row for each open task, the database ones and the two Camunda cards, oldest first; the wait is hours from the same start the cards use. */
    private List<DashboardWorkTaskRowsInner> taskRows(DashboardRange.Resolved r, List<DashboardRepository.TaskRow> camundaRows) {
        List<DashboardRepository.TaskRow> all = new ArrayList<>(camundaRows);
        if (!r.projects().isEmpty()) {
            all.addAll(repository.taskRows(r.projects(), r.from(), r.to()));
        }
        all.sort(java.util.Comparator.comparing(DashboardRepository.TaskRow::entered, java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())));
        List<DashboardWorkTaskRowsInner> out = new ArrayList<>();
        for (DashboardRepository.TaskRow t : all) {
            DashboardWorkTaskRowsInner row = new DashboardWorkTaskRowsInner(t.project(), t.group(), t.task());
            if (t.workpack() != null) {
                row.setWorkpackNumber(t.workpack());
            }
            if (t.entered() != null) {
                row.setWaitHours(hoursSince(t.entered()));
            }
            out.add(row);
        }
        return out;
    }

    private List<DashboardWorkOpenTasksInner> openTasks(DashboardRange.Resolved r) {
        List<DashboardWorkOpenTasksInner> out = new ArrayList<>();
        if (!r.projects().isEmpty()) {
            for (DashboardRepository.OpenTask t : repository.openTasks(r.projects(), r.from(), r.to())) {
                out.add(new DashboardWorkOpenTasksInner(t.project(), t.group(), t.count()));
            }
        }
        return out;
    }

    private static DashboardStatusColumn column(DashboardStatusColumn.StatusEnum status, int count, List<DashboardRoleCard> roles) {
        return new DashboardStatusColumn(status, count, roles);
    }

    private void card(List<DashboardRoleCard> into, String group, String task, DashboardRoleCard.UnitEnum unit, DashboardRepository.Wait wait) {
        if (wait == null || wait.count() == 0) {
            return;
        }
        DashboardRoleCard c = new DashboardRoleCard(group, task, wait.count(), unit);
        if (wait.oldest() != null) {
            c.setOldestWaitHours(hoursSince(wait.oldest()));
        }
        into.add(c);
    }

    /** Hours from the entry to now, never below 0 (a cut-off in the future is not a wait yet). */
    private BigDecimal hoursSince(Instant entered) {
        long minutes = Math.max(0, Duration.between(entered, clock.instant()).toMinutes());
        return BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 1, RoundingMode.HALF_UP);
    }

    private DashboardWorkProgress progress(DashboardRange.Resolved r) {
        DashboardWorkProgress p = new DashboardWorkProgress();
        if (r.projects().isEmpty()) {
            p.setEstimatedHours(BigDecimal.ZERO);
            return p;
        }
        p.setEstimatedHours(repository.estimate(r.projects()).hours());
        Optional<LocalDate> week = repository.lastLockedWeek(r.to());
        if (week.isPresent()) {
            p.setLastWeekEnding(week.get());
            Optional.ofNullable(repository.gainedPoints(r.projects(), week.get())).ifPresent(v -> p.setGainedLastWeekPoints(v.setScale(1, RoundingMode.HALF_UP)));
            Optional.ofNullable(repository.earned(r.projects(), week.get())).ifPresent(p::setEarnedHours);
        }
        return p;
    }

    /** The rows of the user's department (plan 3.1). A row with no single-table source, and the Camunda rows, are not drawn. */
    private List<DashboardWorkTasksPendingInner> tasksPending(DashboardRange.Resolved r, Set<String> groups, Map<String, Integer> counts, Map<String, DashboardRepository.Wait> sheets,
            DashboardRepository.Wait awaiting, DashboardRepository.Wait unscheduled, DashboardRepository.Wait weeks) {
        List<DashboardWorkTasksPendingInner> rows = new ArrayList<>();
        if (groups.stream().anyMatch(PPC::contains)) {
            row(rows, "Draft Work Packs", counts.getOrDefault("Draft", 0));
            row(rows, "Released, not scheduled", unscheduled == null ? 0 : unscheduled.count());
            row(rows, "Hours with PPC Team", count(sheets.get("Ppc")));
        } else if (groups.stream().anyMatch(PRODUCTION::contains)) {
            row(rows, "Work Packs in progress", counts.getOrDefault("In Progress", 0));
            row(rows, "Waiting for Workers", awaiting == null ? 0 : awaiting.count());
            row(rows, "Hours with Timekeeper", count(sheets.get("Timekeeper")));
            row(rows, "Hours with Production Supervisor", count(sheets.get("ProductionSupervisor")));
        } else if (groups.contains("project-engineer")) {
            row(rows, "Drawings not approved (Draft Work Packs)", r.projects().isEmpty() ? 0 : repository.draftsWithUnapprovedDrawing(r.projects()));
        } else if (groups.contains("project-manager")) {
            row(rows, "Weeks waiting for approval", count(weeks));
        }
        return rows;
    }

    private static int count(DashboardRepository.Wait w) {
        return w == null ? 0 : w.count();
    }

    private static void row(List<DashboardWorkTasksPendingInner> rows, String type, int value) {
        rows.add(new DashboardWorkTasksPendingInner(type, BigDecimal.valueOf(value), DashboardWorkTasksPendingInner.UnitEnum.COUNT));
    }

    // --- man-hours -----------------------------------------------------------------------------------------------------------------

    public DashboardManHours manHours(DashboardRange.Resolved r) {
        List<String> projects = r.projects();
        if (projects.isEmpty()) {
            return new DashboardManHours(r.from(), r.to(), 0, BigDecimal.ZERO);
        }
        DashboardRepository.Estimate estimate = repository.estimate(projects);
        DashboardManHours m = new DashboardManHours(r.from(), r.to(), estimate.workpacks(), estimate.hours());
        m.setActualHours(repository.actual(projects, r.from(), r.to()));
        m.setPlanHours(repository.plan(projects, r.to()));
        repository.lastLockedWeek(r.to()).map(w -> repository.earned(projects, w)).ifPresent(m::setEarnedHours);
        Map<String, BigDecimal> estimated = repository.estimatedByPhase(projects);
        Map<String, BigDecimal> actual = repository.actualByPhase(projects, r.from(), r.to());
        Optional<LocalDate> locked = repository.lastLockedWeek(r.to());
        Map<String, BigDecimal> earnedByPhase = locked.map(w -> repository.earnedByPhase(projects, w)).orElse(Map.of());
        Map<String, int[]> byStatus = repository.workPacksByPhaseAndStatus(projects);
        Map<String, List<DashboardRepository.PhaseItem>> items = repository.workPacksByPhase(projects);
        List<DashboardManHoursPhasesInner> phases = new ArrayList<>();
        for (String phase : PHASES) {
            DashboardManHoursPhasesInner p = new DashboardManHoursPhasesInner(DashboardManHoursPhasesInner.PhaseEnum.fromValue(phase), estimated.getOrDefault(phase, BigDecimal.ZERO));
            p.setActualHours(actual.getOrDefault(phase, BigDecimal.ZERO));
            if (locked.isPresent()) {
                p.setEarnedHours(earnedByPhase.getOrDefault(phase, BigDecimal.ZERO).setScale(1, RoundingMode.HALF_UP));
            }
            if (m.getPlanHours() != null && estimate.hours().signum() > 0) { // BPA-148 (ASSUMPTION): the plan is per activity, so each phase takes its share by estimate
                p.setPlanHours(m.getPlanHours().multiply(estimated.getOrDefault(phase, BigDecimal.ZERO)).divide(estimate.hours(), 1, RoundingMode.HALF_UP));
            }
            int[] c = byStatus.getOrDefault(phase, new int[4]);
            p.setWorkpacks(new com.lcs.star.bpa.api.generated.model.DashboardManHoursPhasesInnerWorkpacks(c[0], c[1], c[2], c[3]));
            p.setItems(items.getOrDefault(phase, List.of()).stream().map(i -> new com.lcs.star.bpa.api.generated.model.DashboardManHoursPhasesInnerItemsInner(i.number(), i.project(), i.status(), i.hours())).toList());
            phases.add(p);
        }
        m.setPhases(phases);
        m.setWeekly(weekly(projects, r.to()));
        return m;
    }

    /** BPA-148: the nine weeks (Friday to Thursday) ending with the week of the range end; earned in a Locked week = the stored earned hours at it minus those at the week before. */
    private List<com.lcs.star.bpa.api.generated.model.DashboardManHoursWeeklyInner> weekly(List<String> projects, LocalDate to) {
        LocalDate end = to.with(java.time.temporal.TemporalAdjusters.nextOrSame(java.time.DayOfWeek.THURSDAY));
        LocalDate first = end.minusWeeks(8);
        java.util.Set<LocalDate> locked = repository.lockedWeeks(first, end);
        List<com.lcs.star.bpa.api.generated.model.DashboardManHoursWeeklyInner> out = new ArrayList<>();
        for (LocalDate week = first; !week.isAfter(end); week = week.plusWeeks(1)) {
            var row = new com.lcs.star.bpa.api.generated.model.DashboardManHoursWeeklyInner(week, locked.contains(week), repository.actual(projects, week.minusDays(6), week));
            if (locked.contains(week)) {
                BigDecimal now = repository.earned(projects, week);
                BigDecimal before = repository.earned(projects, week.minusWeeks(1));
                if (now != null) {
                    row.setEarnedHours(now.subtract(before == null ? BigDecimal.ZERO : before));
                }
            }
            out.add(row);
        }
        return out;
    }

    // --- work-pack-hours -----------------------------------------------------------------------------------------------------------

    /** Earned per Work Pack = approved percentage of the last Locked week / 100 x the estimate (ASSUMPTION of BPA-140; it does not sum to the activity's earned man-hours). */
    public DashboardWorkPackHours workPackHours(DashboardRange.Resolved r) {
        List<DashboardWorkPackHoursRowsInner> rows = new ArrayList<>();
        if (!r.projects().isEmpty()) {
            LocalDate week = repository.lastLockedWeek(r.to()).orElse(null);
            for (DashboardRepository.WorkPackRow w : repository.workPackRows(r.projects(), r.from(), r.to(), week)) {
                BigDecimal earned = w.approvedPct() == null ? BigDecimal.ZERO : w.approvedPct().multiply(w.estimated()).divide(BigDecimal.valueOf(100), 1, RoundingMode.HALF_UP);
                List<String> phases = w.phases().isEmpty() ? List.of() : Arrays.asList(w.phases().split(","));
                DashboardWorkPackHoursRowsInner row = new DashboardWorkPackHoursRowsInner(w.number(), w.project(), phases, w.estimated(), earned, w.actual());
                row.setStatus(DashboardWorkPackHoursRowsInner.StatusEnum.fromValue(w.status()));
                row.setPlannedStart(w.plannedStart());
                row.setPlannedEnd(w.plannedEnd());
                rows.add(row);
            }
        }
        return new DashboardWorkPackHours(r.from(), r.to(), rows);
    }
}
