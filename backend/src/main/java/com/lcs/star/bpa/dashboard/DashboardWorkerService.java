package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.api.generated.model.DashboardManpower;
import com.lcs.star.bpa.api.generated.model.DashboardManpowerCrewsInner;
import com.lcs.star.bpa.api.generated.model.DashboardManpowerNextWeek;
import com.lcs.star.bpa.api.generated.model.DashboardManpowerNextWeekPositionsInner;
import com.lcs.star.bpa.api.generated.model.DashboardManpowerPositionsInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorker;
import com.lcs.star.bpa.api.generated.model.DashboardWorkerHoursInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkerRow;
import com.lcs.star.bpa.api.generated.model.DashboardWorkerTimeSheetsInner;
import com.lcs.star.bpa.api.generated.model.DashboardWorkers;
import com.lcs.star.bpa.scope.ProjectScope;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Service;
import org.springframework.web.ErrorResponseException;

/**
 * The figures of the Manpower, Workers and Worker reads (BPA-141; contract BPA-138, plan BPA-141). Workers are the distinct Workers with a non-Rejected line in the range, in the user's projects
 * (ASSUMPTION, BPA-127). Direct Hire / Rental follow {@code worker.agency_flag} (ASSUMPTION C11; {@code employee_type} replaces it when BPA-123 lands) and Position is {@code worker.role}
 * (ASSUMPTION, Khitaba to confirm). The Workers row {@code hours} is the non-Rejected hours in the range (ASSUMPTION of BPA-141: the contract does not define it).
 */
@Service
public class DashboardWorkerService {

    static final String NOT_FOUND = "Worker not found";

    private final DashboardWorkerRepository repository;
    private final ProjectScope projectScope;
    private final Clock clock;
    private final ZoneId businessZone;

    DashboardWorkerService(DashboardWorkerRepository repository, ProjectScope projectScope, Clock clock, ZoneId businessZone) {
        this.repository = repository;
        this.projectScope = projectScope;
        this.clock = clock;
        this.businessZone = businessZone;
    }

    private List<DashboardWorkerRepository.WorkerRow> rows(DashboardRange.Resolved r) {
        return r.projects().isEmpty() ? List.of() : repository.workersWithHours(r.projects(), r.from(), r.to());
    }

    public DashboardManpower manpower(DashboardRange.Resolved r) {
        List<DashboardWorkerRepository.WorkerRow> rows = rows(r);
        int rental = (int) rows.stream().filter(DashboardWorkerRepository.WorkerRow::agency).count();
        DashboardManpower m = new DashboardManpower(r.from(), r.to(), rows.size(), rows.size() - rental, rental);
        if (r.projects().isEmpty()) {
            return m;
        }
        m.setOnLeave((int) rows.stream().filter(DashboardWorkerRepository.WorkerRow::onLeave).count());
        Map<String, int[]> byRole = new TreeMap<>();
        for (DashboardWorkerRepository.WorkerRow w : rows) {
            byRole.computeIfAbsent(w.role(), k -> new int[2])[w.agency() ? 1 : 0]++;
        }
        List<DashboardManpowerPositionsInner> positions = new ArrayList<>();
        byRole.forEach((role, n) -> positions.add(new DashboardManpowerPositionsInner(role, n[0], n[1])));
        m.setPositions(positions);
        m.setNextWeek(nextWeek(r.projects()));
        m.setCrews(crews(r));
        return m;
    }

    /** BPA-148 (ASSUMPTION): the crews by yard supervisor and project, with next week as the Manpower read already defines it. */
    private List<DashboardManpowerCrewsInner> crews(DashboardRange.Resolved r) {
        LocalDate from = LocalDate.ofInstant(clock.instant(), businessZone).with(java.time.temporal.TemporalAdjusters.next(java.time.DayOfWeek.FRIDAY));
        List<DashboardManpowerCrewsInner> out = new ArrayList<>();
        for (DashboardWorkerRepository.Crew c : repository.crews(r.projects(), r.from(), r.to(), from, from.plusDays(6))) {
            out.add(new DashboardManpowerCrewsInner(c.supervisor(), c.projectRef(), c.crew(), c.directHire(), c.rental(), c.withHours(), c.approvedHours(), c.onLeaveNextWeek()));
        }
        return out;
    }

    /** BPA-118 (ASSUMPTION; Q3): next week = the Friday to Thursday after the business date; the crew of the projects by position, and who is on leave in it. */
    private DashboardManpowerNextWeek nextWeek(List<String> projects) {
        LocalDate from = LocalDate.ofInstant(clock.instant(), businessZone).with(java.time.temporal.TemporalAdjusters.next(java.time.DayOfWeek.FRIDAY));
        LocalDate to = from.plusDays(6);
        Map<String, int[]> byRole = new TreeMap<>();
        for (DashboardWorkerRepository.CrewMember c : repository.crew(projects, from, to)) {
            byRole.computeIfAbsent(c.role(), k -> new int[2])[c.onLeave() ? 1 : 0]++;
        }
        List<DashboardManpowerNextWeekPositionsInner> positions = new ArrayList<>();
        byRole.forEach((role, n) -> positions.add(new DashboardManpowerNextWeekPositionsInner(role, n[0], n[1])));
        return new DashboardManpowerNextWeek(from, to, positions);
    }

    public DashboardWorkers workers(DashboardRange.Resolved r) {
        List<DashboardWorkerRow> out = new ArrayList<>();
        Map<String, String[]> top = r.projects().isEmpty() ? Map.of() : repository.topWorkPacks(r.projects(), r.from(), r.to());
        for (DashboardWorkerRepository.WorkerRow w : rows(r)) {
            DashboardWorkerRow row = new DashboardWorkerRow(w.badgeNo(), w.name(), w.role(), DashboardWorkerRow.EmployeeTypeEnum.fromValue(w.agency() ? "Rental" : "Direct Hire"), w.workpacks(), w.hours(), w.onLeave());
            row.setDepartment(w.department()); // BPA-118: for the Manpower views by Department and Yard Supervisor
            row.setYardSupervisor(w.yardSupervisor());
            String[] t = top.get(w.badgeNo()); // BPA-148 (ASSUMPTION): the project and the Work Pack and phase with the most hours
            if (t != null) {
                row.setProjectRef(t[0]);
                row.setWorkpackPhase(t[1]);
            }
            out.add(row);
        }
        return new DashboardWorkers(r.from(), r.to(), out);
    }

    /** One Worker: 404 when unknown; 403 when the Worker has no line of any status in the user's projects (the Worker is not named in the answer). No dates, no filters (U-D92). */
    public DashboardWorker worker(String username, String badgeNo) {
        DashboardWorkerRepository.Worker w = repository.worker(badgeNo).orElseThrow(() -> problem(HttpStatus.NOT_FOUND, NOT_FOUND));
        List<String> projects = projectScope.projectsOf(username);
        if (projects.isEmpty() || !repository.hasLineIn(w.id(), projects)) {
            throw problem(HttpStatus.FORBIDDEN, "This Worker has no hours in your projects"); // ASSUMPTION: the contract gives the status only
        }
        List<DashboardWorkerHoursInner> hours = new ArrayList<>();
        for (DashboardWorkerRepository.HoursRow h : repository.hoursByWorkPackAndPhase(w.id(), projects)) {
            hours.add(new DashboardWorkerHoursInner(h.workpackNumber(), h.projectRef(), h.phase(), h.approved(), h.inApproval()));
        }
        List<DashboardWorkerTimeSheetsInner> sheets = new ArrayList<>();
        for (DashboardWorkerRepository.LineRow l : repository.lines(w.id(), projects)) {
            String status = LineStatus.of(l.status(), l.stage());
            if (status != null) {
                sheets.add(new DashboardWorkerTimeSheetsInner(l.id(), l.workDate(), l.workpackNumber(), l.phase(), l.hours(), DashboardWorkerTimeSheetsInner.StatusEnum.fromValue(status)));
            }
        }
        LocalDate today = LocalDate.ofInstant(clock.instant(), businessZone);
        DashboardWorker out = new DashboardWorker(w.badgeNo(), w.name(), w.role(), DashboardWorker.EmployeeTypeEnum.fromValue(w.agency() ? "Rental" : "Direct Hire"), w.department(), repository.onLeaveOn(w.id(), today),
                hours, sheets);
        if (w.yardSupervisor() != null) {
            out.setYardSupervisor(w.yardSupervisor()); // BPA-148: the Worker page shows the Yard Supervisor as the prototype does
        }
        return out;
    }

    private static ErrorResponseException problem(HttpStatus status, String detail) {
        return new ErrorResponseException(status, ProblemDetail.forStatusAndDetail(status, detail), null);
    }
}
