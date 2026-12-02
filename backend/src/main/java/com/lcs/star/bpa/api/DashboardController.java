package com.lcs.star.bpa.api;

import com.lcs.star.bpa.api.generated.DashboardApi;
import com.lcs.star.bpa.api.generated.model.DashboardManHours;
import com.lcs.star.bpa.api.generated.model.DashboardManpower;
import com.lcs.star.bpa.api.generated.model.DashboardProject;
import com.lcs.star.bpa.api.generated.model.DashboardProjects;
import com.lcs.star.bpa.api.generated.model.DashboardTimeSheets;
import com.lcs.star.bpa.api.generated.model.DashboardWork;
import com.lcs.star.bpa.api.generated.model.DashboardWorkPackHours;
import com.lcs.star.bpa.api.generated.model.DashboardWorker;
import com.lcs.star.bpa.api.generated.model.DashboardWorkers;
import com.lcs.star.bpa.dashboard.DashboardRange;
import com.lcs.star.bpa.dashboard.DashboardService;
import com.lcs.star.bpa.scope.ProjectNotAssignedException;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestController;

/**
 * The dashboard reads of {@code /api/v1/me/dashboard/*} (BPA-138). BPA-140 builds {@code work}, {@code man-hours} and {@code work-pack-hours}. The generated interface has one
 * method per read, so the six reads of the later slices (BPA-141 to BPA-143) answer 404 "Not found" until their slice replaces the body: the answer they gave before (plan BPA-140, Q1).
 */
@RestController
public class DashboardController implements DashboardApi {

    private final DashboardRange range;
    private final DashboardService service;

    public DashboardController(DashboardRange range, DashboardService service) {
        this.range = range;
        this.service = service;
    }

    @Override
    public ResponseEntity<DashboardWork> getDashboardWork(LocalDate from, LocalDate to, List<String> project) {
        Authentication user = user();
        return ResponseEntity.ok(service.work(range.resolve(user.getName(), from, to, project), groups(user)));
    }

    @Override
    public ResponseEntity<DashboardManHours> getDashboardManHours(LocalDate from, LocalDate to, List<String> project) {
        return ResponseEntity.ok(service.manHours(range.resolve(user().getName(), from, to, project)));
    }

    @Override
    public ResponseEntity<DashboardWorkPackHours> getDashboardWorkPackHours(LocalDate from, LocalDate to, List<String> project) {
        return ResponseEntity.ok(service.workPackHours(range.resolve(user().getName(), from, to, project)));
    }

    // --- not built yet: BPA-141 (manpower, workers), BPA-142 (time-sheets), BPA-143 (projects) -------------------------------------

    @Override
    public ResponseEntity<DashboardManpower> getDashboardManpower(LocalDate from, LocalDate to, List<String> project) {
        throw notBuilt();
    }

    @Override
    public ResponseEntity<DashboardProject> getDashboardProject(String projectRef) {
        throw notBuilt();
    }

    @Override
    public ResponseEntity<DashboardTimeSheets> getDashboardTimeSheets(LocalDate from, LocalDate to, List<String> project) {
        throw notBuilt();
    }

    @Override
    public ResponseEntity<DashboardWorker> getDashboardWorker(String badgeNo) {
        throw notBuilt();
    }

    @Override
    public ResponseEntity<DashboardProjects> listDashboardProjects() {
        throw notBuilt();
    }

    @Override
    public ResponseEntity<DashboardWorkers> listDashboardWorkers(LocalDate from, LocalDate to, List<String> project) {
        throw notBuilt();
    }

    private static ErrorResponseException notBuilt() {
        return new ErrorResponseException(HttpStatus.NOT_FOUND, ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Not found"), null);
    }

    private static Authentication user() {
        return SecurityContextHolder.getContext().getAuthentication();
    }

    private static Set<String> groups(Authentication user) {
        return user.getAuthorities().stream().map(a -> a.getAuthority()).collect(Collectors.toSet());
    }

    @ExceptionHandler(ProjectNotAssignedException.class)
    ResponseEntity<ProblemDetail> notAssigned(ProjectNotAssignedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, e.getMessage()));
    }
}
