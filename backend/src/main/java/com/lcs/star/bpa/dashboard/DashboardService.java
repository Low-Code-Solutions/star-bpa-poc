package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.api.generated.model.DashboardManHours;
import com.lcs.star.bpa.api.generated.model.DashboardManHoursPhasesInner;
import com.lcs.star.bpa.api.generated.model.DashboardRoleCard;
import com.lcs.star.bpa.api.generated.model.DashboardStatusColumn;
import com.lcs.star.bpa.api.generated.model.DashboardWork;
import com.lcs.star.bpa.api.generated.model.DashboardWorkPackHours;
import com.lcs.star.bpa.api.generated.model.DashboardWorkPackHoursRowsInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkProgress;
import com.lcs.star.bpa.api.generated.model.DashboardWorkTasksPendingInner;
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

    private final DashboardRepository repository;
    private final Clock clock;

    DashboardService(DashboardRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    // --- work ----------------------------------------------------------------------------------------------------------------------

    public DashboardWork work(DashboardRange.Resolved r, Set<String> groups) {
        List<String> projects = r.projects();
        Map<String, Integer> counts = projects.isEmpty() ? Map.of() : repository.workPacksByStatus(projects);
        Map<String, DashboardRepository.Wait> sheets = projects.isEmpty() ? Map.of() : repository.timeSheetsByStage(projects, r.from(), r.to());
        DashboardRepository.Wait awaiting = projects.isEmpty() ? null : repository.awaitingFile(projects);
        DashboardRepository.Wait unscheduled = projects.isEmpty() ? null : repository.releasedNotScheduled(projects);
        DashboardRepository.Wait weeks = repository.weeksWaiting();

        List<DashboardRoleCard> released = new ArrayList<>();
        card(released, "production-team", "Submit Worker assignment", DashboardRoleCard.UnitEnum.WORK_PACKS, awaiting);
        card(released, "production-planner", "Schedule Work Pack", DashboardRoleCard.UnitEnum.WORK_PACKS, unscheduled);
        List<DashboardRoleCard> inProgress = new ArrayList<>();
        card(inProgress, "timekeeper", "Validate hours", DashboardRoleCard.UnitEnum.TIME_SHEETS, sheets.get("Timekeeper"));
        card(inProgress, "production-supervisor", "Approve hours", DashboardRoleCard.UnitEnum.TIME_SHEETS, sheets.get("ProductionSupervisor"));
        card(inProgress, "ppc-team", "Final approval of hours", DashboardRoleCard.UnitEnum.TIME_SHEETS, sheets.get("Ppc"));
        card(inProgress, "project-manager", "Approve the week's progress", DashboardRoleCard.UnitEnum.WEEKS, weeks);

        List<DashboardStatusColumn> statuses = List.of(
                column(DashboardStatusColumn.StatusEnum.DRAFT, counts.getOrDefault("Draft", 0), List.of()),
                column(DashboardStatusColumn.StatusEnum.RELEASED, counts.getOrDefault("Released", 0), released),
                column(DashboardStatusColumn.StatusEnum.IN_PROGRESS, counts.getOrDefault("In Progress", 0), inProgress));

        DashboardWork work = new DashboardWork(r.from(), r.to(), statuses, tasksPending(r, groups, counts, sheets, awaiting, unscheduled, weeks));
        work.setProgress(progress(r));
        return work;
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
            row(rows, "Weeks waiting for approval", weeks.count());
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
        List<DashboardManHoursPhasesInner> phases = new ArrayList<>();
        for (String phase : PHASES) {
            DashboardManHoursPhasesInner p = new DashboardManHoursPhasesInner(DashboardManHoursPhasesInner.PhaseEnum.fromValue(phase), estimated.getOrDefault(phase, BigDecimal.ZERO));
            p.setActualHours(actual.getOrDefault(phase, BigDecimal.ZERO));
            phases.add(p);
        }
        m.setPhases(phases);
        return m;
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
                rows.add(new DashboardWorkPackHoursRowsInner(w.number(), w.project(), phases, w.estimated(), earned, w.actual()));
            }
        }
        return new DashboardWorkPackHours(r.from(), r.to(), rows);
    }
}
