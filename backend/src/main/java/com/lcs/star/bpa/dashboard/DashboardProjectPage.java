package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.api.generated.model.DashboardProject;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfActivities;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfCbs;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfCrew;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfFacilities;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfHistory;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfHoursByWeek;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfMaterials;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfWeeklyProgress;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfWorkers;
import com.lcs.star.bpa.api.generated.model.DashboardProjectAllOfWorkpacks;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.IsoFields;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Component;

/**
 * Fills the nine lists of a live project's page (BPA-118 checkpoint 7; decision of the Build Lead, 8 Dec 2026, without the Product Owner's approval). The page already holds its totals; these are the
 * same figures by facility, activity, Work Pack, week and so on. ASSUMPTIONS: a percentage or hours figure with no stored value reads 0 (the contract's numbers are required); the week number is the ISO
 * week of the week-ending Thursday (plan question 5); an activity's facility is its CRPO and its facility name; budget is the activity's budgeted units and variance is the code's forecast minus budget;
 * the revision notice is not supplied (plan question 4). Nothing is invented: every figure is a stored one or a sum of stored ones.
 */
@Component
class DashboardProjectPage {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final LocalDate NO_WEEK = LocalDate.of(1900, 1, 1);

    private final DashboardProjectPageRepository repository;
    private final ZoneId zone;

    DashboardProjectPage(DashboardProjectPageRepository repository, ZoneId businessZone) {
        this.repository = repository;
        this.zone = businessZone;
    }

    private static BigDecimal zero(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    private static BigDecimal pct(BigDecimal part, BigDecimal whole) {
        return whole == null || whole.signum() == 0 ? BigDecimal.ZERO : zero(part).multiply(HUNDRED).divide(whole, 1, RoundingMode.HALF_UP);
    }

    private static String weekLabel(LocalDate weekEnding) {
        return "Week " + weekEnding.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
    }

    void fill(DashboardProject page, String project, LocalDate lockedWeek, BigDecimal projectEstimate) {
        LocalDate week = lockedWeek == null ? NO_WEEK : lockedWeek;
        var activities = repository.activities(project, week);
        page.setActivities(activities.stream().map(a -> new DashboardProjectAllOfActivities(a.activity(), nz(a.discipline()), nz(a.facility()), a.wbs(), nz(a.cbs()), a.workpacks(), a.estimated(),
                pct(a.earned(), a.estimated()), pct(a.plan(), a.estimated()), zero(a.earned()).subtract(zero(a.plan())))).toList());

        Map<String, BigDecimal[]> facilities = new LinkedHashMap<>(); // facility -> {activities, workpacks, estimated, earned}
        Map<String, String> names = new LinkedHashMap<>();
        for (var a : activities) {
            String key = nz(a.facility());
            names.putIfAbsent(key, nz(a.facilityName()));
            BigDecimal[] sums = facilities.computeIfAbsent(key, k -> new BigDecimal[] {BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO});
            sums[0] = sums[0].add(BigDecimal.ONE);
            sums[1] = sums[1].add(BigDecimal.valueOf(a.workpacks()));
            sums[2] = sums[2].add(zero(a.estimated()));
            sums[3] = sums[3].add(zero(a.earned()));
        }
        List<DashboardProjectAllOfFacilities> facilityRows = new ArrayList<>();
        facilities.forEach((key, s) -> facilityRows.add(new DashboardProjectAllOfFacilities(key, names.get(key), s[0].intValue(), s[1].intValue(), s[2], pct(s[3], s[2]))));
        page.setFacilities(facilityRows);

        Map<String, List<DashboardProjectAllOfCrew>> crew = new LinkedHashMap<>();
        for (var c : repository.crew(project)) {
            crew.computeIfAbsent(c.workpack(), k -> new ArrayList<>()).add(new DashboardProjectAllOfCrew(c.badgeNo(), c.name(), c.position(), c.estimatedHours()));
        }
        List<DashboardProjectAllOfWorkpacks> workpacks = new ArrayList<>();
        for (var w : repository.workPacks(project, week)) {
            BigDecimal earned = w.approvedPct() == null ? BigDecimal.ZERO : w.estimated().multiply(w.approvedPct()).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            var row = new DashboardProjectAllOfWorkpacks(w.number(), w.activity(), w.status(), w.estimated(), earned, w.actual(), w.workers(), w.dateToComplete());
            row.setCrew(crew.get(w.number())); // absent when nobody is assigned
            workpacks.add(row);
        }
        page.setWorkpacks(workpacks);

        TreeMap<LocalDate, Map<String, BigDecimal>> byWeek = new TreeMap<>();
        for (var l : repository.lines(project)) {
            String status = LineStatus.of(l.status(), l.stage());
            if (status == null) {
                continue; // not listed (ASSUMPTION of BPA-141 and BPA-142)
            }
            LocalDate ending = l.workDate().plusDays((4 - l.workDate().getDayOfWeek().getValue() + 7) % 7); // the Thursday that ends the week
            byWeek.computeIfAbsent(ending, k -> new LinkedHashMap<>()).merge(status, l.hours(), BigDecimal::add);
        }
        List<DashboardProjectAllOfHoursByWeek> hours = new ArrayList<>();
        byWeek.forEach((ending, s) -> hours.add(new DashboardProjectAllOfHoursByWeek(weekLabel(ending), zero(s.get("Draft")), zero(s.get("With Timekeeper")), zero(s.get("With Production Supervisor")),
                zero(s.get("With PPC Team")), zero(s.get("Returned")), zero(s.get("Approved")))));
        page.setHoursByWeek(hours);

        page.setWorkers(repository.workers(project).stream().map(w -> {
            var row = new DashboardProjectAllOfWorkers(w.badgeNo(), w.name(), w.position(), w.agency() ? DashboardProjectAllOfWorkers.EmployeeTypeEnum.RENTAL : DashboardProjectAllOfWorkers.EmployeeTypeEnum.DIRECT_HIRE,
                    nz(w.department()), nz(w.phases()), w.hours());
            row.setYardSupervisor(w.yardSupervisor());
            return row;
        }).toList());

        page.setMaterials(repository.materials(project).stream().map(m -> {
            var row = new DashboardProjectAllOfMaterials(m.number(), m.status(), m.lines() == 0 ? "No material lines" : m.lines() + (m.lines() == 1 ? " material line" : " material lines"), m.drawing(),
                    m.drawingStatus() == null ? "No revision" : m.drawingStatus());
            row.setTraceabilityNo(m.traceability());
            return row;
        }).toList());

        var weeks = repository.weeks(project);
        page.setWeeklyProgress(weeks.stream().map(w -> new DashboardProjectAllOfWeeklyProgress(weekLabel(w.weekEnding()), LocalDate.ofInstant(w.cutOff(), zone), pct(w.earned(), projectEstimate),
                pct(w.plan(), projectEstimate), zero(w.earned()), zero(w.actual()), w.status())).toList());
        List<DashboardProjectAllOfHistory> history = new ArrayList<>();
        for (var w : weeks) {
            if ("Locked".equals(w.status())) {
                history.add(new DashboardProjectAllOfHistory(weekLabel(w.weekEnding()), "Week locked" + (w.approvedBy() == null ? "" : " by " + w.approvedBy())));
            }
            if (w.reopenedAt() != null) {
                history.add(new DashboardProjectAllOfHistory(weekLabel(w.weekEnding()), "Week reopened" + (w.reopenedBy() == null ? "" : " by " + w.reopenedBy()) + (w.reopenReason() == null ? "" : ": " + w.reopenReason())));
            }
        }
        page.setHistory(history);

        page.setCbs(repository.cbs(project, week).stream().map(c -> new DashboardProjectAllOfCbs(c.cbs(), c.activity(), zero(c.budget()), c.earned(), c.actual(), c.forecast(),
                c.forecast().subtract(zero(c.budget())))).toList());
    }

    private static String nz(String v) {
        return v == null ? "" : v;
    }
}
