package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.api.generated.model.DashboardManpower;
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
        return m;
    }

    public DashboardWorkers workers(DashboardRange.Resolved r) {
        List<DashboardWorkerRow> out = new ArrayList<>();
        for (DashboardWorkerRepository.WorkerRow w : rows(r)) {
            out.add(new DashboardWorkerRow(w.badgeNo(), w.name(), w.role(), DashboardWorkerRow.EmployeeTypeEnum.fromValue(w.agency() ? "Rental" : "Direct Hire"), w.workpacks(), w.hours(), w.onLeave()));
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
            String status = status(l);
            if (status != null) {
                sheets.add(new DashboardWorkerTimeSheetsInner(l.id(), l.workDate(), l.workpackNumber(), l.phase(), l.hours(), DashboardWorkerTimeSheetsInner.StatusEnum.fromValue(status)));
            }
        }
        LocalDate today = LocalDate.ofInstant(clock.instant(), businessZone);
        return new DashboardWorker(w.badgeNo(), w.name(), w.role(), DashboardWorker.EmployeeTypeEnum.fromValue(w.agency() ? "Rental" : "Direct Hire"), w.department(), repository.onLeaveOn(w.id(), today),
                hours, sheets);
    }

    /** The contract's status of a line: a Submitted line is with the stage that holds it; a line Submitted at no open stage is not listed. */
    private static String status(DashboardWorkerRepository.LineRow l) {
        return switch (l.status()) {
            case "Draft", "Returned", "Approved" -> l.status();
            case "Submitted" -> l.stage() == null ? null : switch (l.stage()) {
                case "Timekeeper" -> "With Timekeeper";
                case "ProductionSupervisor" -> "With Production Supervisor";
                case "Ppc" -> "With PPC Team";
                default -> null;
            };
            default -> null;
        };
    }

    private static ErrorResponseException problem(HttpStatus status, String detail) {
        return new ErrorResponseException(status, ProblemDetail.forStatusAndDetail(status, detail), null);
    }
}
