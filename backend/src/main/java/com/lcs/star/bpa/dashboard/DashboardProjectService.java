package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.api.generated.model.DashboardProject;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfTotals;
import com.lcs.star.bpa.api.generated.model.DashboardProjectRow;
import com.lcs.star.bpa.api.generated.model.DashboardProjectRowAllOfWorkpackStatus;
import com.lcs.star.bpa.api.generated.model.DashboardProjects;
import com.lcs.star.bpa.scope.ProjectScope;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.IsoFields;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * The two project reads of BPA-143, built under BPA-118 checkpoint 2 (decision of the Build Lead, 7 Dec 2026, reversing the 3 Dec decision that they stay on WireMock). The figures are the
 * dashboard reads' own, for one project: the estimate and the stored earned hours at the last Locked week, the plan up to that week, and the approved hours up to its end; nothing is recomputed
 * here. The nine lists of the page are filled for a live project (checkpoint 7, {@link DashboardProjectPage}). ASSUMPTIONS: the week number is the ISO week of the Thursday (plan question 5); the page's totals need a Locked week, stored earned hours and
 * a plan; a project is live when a Work Pack is In Progress; the first activity by reference gives the Facility Type and the CRPO No.
 */
@Service
public class DashboardProjectService {

    private static final LocalDate EPOCH = LocalDate.of(2000, 1, 1);

    private final DashboardRepository repository;
    private final ProjectScope projectScope;
    private final DashboardProjectPage pageLists;
    private final Clock clock;
    private final ZoneId businessZone;

    DashboardProjectService(DashboardRepository repository, ProjectScope projectScope, DashboardProjectPage pageLists, Clock clock, ZoneId businessZone) {
        this.repository = repository;
        this.projectScope = projectScope;
        this.pageLists = pageLists;
        this.clock = clock;
        this.businessZone = businessZone;
    }

    /** The figures of one live project; earned, plan and actual are null until a Locked week exists, and earned or plan stay null when nothing is stored. */
    private record Figures(int workpacks, BigDecimal estimated, LocalDate week, BigDecimal earned, BigDecimal plan, BigDecimal actual) {
        BigDecimal earnedPct() {
            return earned == null || estimated.signum() == 0 ? null : earned.multiply(BigDecimal.valueOf(100)).divide(estimated, 1, RoundingMode.HALF_UP);
        }

        BigDecimal delta() {
            return earned == null || plan == null ? null : earned.subtract(plan);
        }
    }

    private Figures figures(String project) {
        List<String> one = List.of(project);
        DashboardRepository.Estimate estimate = repository.estimate(one);
        Optional<LocalDate> week = repository.lastLockedWeek(LocalDate.ofInstant(clock.instant(), businessZone));
        if (week.isEmpty()) {
            return new Figures(estimate.workpacks(), estimate.hours(), null, null, null, null);
        }
        return new Figures(estimate.workpacks(), estimate.hours(), week.get(), repository.earned(one, week.get()), repository.plan(one, week.get()), repository.actual(one, EPOCH, week.get()));
    }

    public DashboardProjects list(String username) {
        List<String> projects = projectScope.projectsOf(username);
        List<DashboardProjectRow> rows = new ArrayList<>();
        if (!projects.isEmpty()) {
            var identities = repository.projectIdentities(projects);
            Set<String> live = repository.liveProjects(projects);
            var byStatus = repository.workPacksByProjectAndStatus(projects);
            for (String p : projects) {
                var i = identities.get(p);
                DashboardProjectRow row = new DashboardProjectRow(p, i.name(), i.stage(), i.health(), live.contains(p));
                row.setFacilityType(i.facilityType());
                row.setYardConstruction(i.yardConstruction());
                row.setCrpoNo(i.crpoNo());
                var s = byStatus.getOrDefault(p, java.util.Map.of());
                row.setWorkpackStatus(new DashboardProjectRowAllOfWorkpackStatus(s.getOrDefault("Draft", 0), s.getOrDefault("Released", 0), s.getOrDefault("In Progress", 0), s.getOrDefault("Completed", 0)));
                if (live.contains(p)) {
                    Figures f = figures(p);
                    row.setWorkpacks(f.workpacks());
                    row.setEstimatedHours(f.estimated());
                    row.setEarnedPct(f.earnedPct());
                    row.setDeltaHours(f.delta());
                    row.setActualHours(f.week() == null ? null : f.actual());
                }
                rows.add(row);
            }
        }
        return new DashboardProjects(rows);
    }

    /** One project. Not the user's, or not there: 403 through {@link ProjectScope#require}, the same answer for both. */
    public DashboardProject project(String username, String projectRef) {
        projectScope.require(username, projectRef);
        List<String> one = List.of(projectRef);
        var i = repository.projectIdentities(one).get(projectRef);
        boolean live = repository.liveProjects(one).contains(projectRef);
        DashboardProject page = new DashboardProject(projectRef, i.name(), i.stage(), i.health(), live);
        page.setFacilityType(i.facilityType());
        page.setYardConstruction(i.yardConstruction());
        page.setCrpoNo(i.crpoNo());
        // the generated model starts every list empty and would send "[]"; the contract says absent while the project is not live (checkpoint 7 fills them for a live one)
        page.setFacilities(null);
        page.setActivities(null);
        page.setWorkpacks(null);
        page.setHoursByWeek(null);
        page.setWorkers(null);
        page.setMaterials(null);
        page.setWeeklyProgress(null);
        page.setCbs(null);
        page.setHistory(null);
        if (live) {
            Figures f = figures(projectRef);
            pageLists.fill(page, projectRef, f.week(), f.estimated()); // BPA-118 checkpoint 7: the nine lists of a live project
            if (f.earned() != null && f.plan() != null && f.earnedPct() != null) {
                int week = f.week().get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
                page.setTotals(new DashboardProjectAllOfTotals(f.estimated(), f.workpacks(), f.earned(), f.earnedPct(), week, f.plan(), f.delta(), f.actual(), week));
            }
        }
        return page;
    }
}
