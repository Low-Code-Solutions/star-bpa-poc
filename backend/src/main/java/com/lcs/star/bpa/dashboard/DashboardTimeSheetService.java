package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.api.generated.model.DashboardTimeSheets;
import com.lcs.star.bpa.api.generated.model.DashboardTimeSheetsRowsInner;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * The Time sheets read (BPA-142; contract BPA-138, plan BPA-142). One row per time sheet line in the range with its stage as the status and the Yard Supervisor of its Worker's yard
 * ({@code worker.work_location} joined to {@code yard}; ASSUMPTION of the BPA-138 plan, Khitaba and Faraz to confirm). A Worker with no work location, or a location with no yard row, is still listed with no
 * Yard Supervisor. The filtering by Yard Supervisor is the portal's (BPA-130): the read returns every row in the range and every Yard Supervisor.
 */
@Service
public class DashboardTimeSheetService {

    private final DashboardTimeSheetRepository repository;

    private final java.time.Clock clock;

    DashboardTimeSheetService(DashboardTimeSheetRepository repository, java.time.Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public DashboardTimeSheets timeSheets(DashboardRange.Resolved r, java.util.Set<String> groups) {
        List<DashboardTimeSheetsRowsInner> rows = new ArrayList<>();
        if (!r.projects().isEmpty()) {
            for (DashboardTimeSheetRepository.SheetRow s : repository.rows(r.projects(), r.from(), r.to())) {
                String status = LineStatus.of(s.status(), s.stage());
                if (status == null) {
                    continue; // a Submitted line at no open stage has no contract status
                }
                DashboardTimeSheetsRowsInner row = new DashboardTimeSheetsRowsInner(s.id(), s.workpackNumber(), s.workDate(), s.hours(), DashboardTimeSheetsRowsInner.StatusEnum.fromValue(status),
                        DashboardTimeSheetsRowsInner.PhaseEnum.fromValue(s.phase()));
                row.setProjectRef(s.projectRef());
                if ("Returned".equals(status) && s.returnedBy() != null) {
                    row.setReturnedBy(DashboardTimeSheetsRowsInner.ReturnedByEnum.fromValue(s.returnedBy()));
                    row.setReturnReason(s.returnReason());
                }
                if (s.yardSupervisor() != null) {
                    row.setYardSupervisor(s.yardSupervisor());
                }
                // BPA-118 (ASSUMPTION): how long a sheet at an approval stage has waited (server clock), and how often a Returned sheet's Work Pack was returned
                if (status.startsWith("With ") && s.entered() != null) {
                    long minutes = Math.max(0, java.time.Duration.between(s.entered(), clock.instant()).toMinutes());
                    row.setWaitingHours(java.math.BigDecimal.valueOf(minutes).divide(java.math.BigDecimal.valueOf(60), 1, java.math.RoundingMode.HALF_UP));
                }
                if ("Returned".equals(status)) {
                    row.setReturnedTimes(s.returned());
                }
                rows.add(row);
            }
        }
        // a leadership-only user is listed the supervisors of its own projects' yards only; a user with no project none (BPA-118)
        List<String> supervisors = !com.lcs.star.bpa.config.PersonaSync.isLeadershipOnly(groups) ? repository.yardSupervisors()
                : r.projects().isEmpty() ? List.of() : repository.yardSupervisors(r.projects());
        return new DashboardTimeSheets(r.from(), r.to(), supervisors, rows);
    }
}
