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
import com.lcs.star.bpa.dashboard.DashboardProjectService;
import com.lcs.star.bpa.dashboard.DashboardRange;
import com.lcs.star.bpa.dashboard.DashboardService;
import com.lcs.star.bpa.dashboard.DashboardTimeSheetService;
import com.lcs.star.bpa.dashboard.DashboardWorkerService;
import com.lcs.star.bpa.scope.ProjectNotAssignedException;
import jakarta.validation.ConstraintViolationException;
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
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.bind.annotation.RestController;

/**
 * The dashboard reads of {@code /api/v1/me/dashboard/*} (BPA-138). BPA-140 builds {@code work}, {@code man-hours} and {@code work-pack-hours}. The generated interface has one
 * method per read, so the six reads of the later slices (BPA-141 to BPA-143) answer 404 "Not found" until their slice replaces the body: the answer they gave before (plan BPA-140, Q1).
 */
@RestController
public class DashboardController implements DashboardApi {

    private final DashboardRange range;
    private final DashboardService service;
    private final DashboardWorkerService workers;
    private final DashboardTimeSheetService sheets;
    private final DashboardProjectService projects;

    public DashboardController(DashboardRange range, DashboardService service, DashboardWorkerService workers, DashboardTimeSheetService sheets, DashboardProjectService projects) {
        this.range = range;
        this.service = service;
        this.workers = workers;
        this.sheets = sheets;
        this.projects = projects;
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

    // BPA-141: the Worker reads
    @Override
    public ResponseEntity<DashboardManpower> getDashboardManpower(LocalDate from, LocalDate to, List<String> project) {
        return ResponseEntity.ok(workers.manpower(range.resolve(user().getName(), from, to, project)));
    }

    @Override
    public ResponseEntity<DashboardWorkers> listDashboardWorkers(LocalDate from, LocalDate to, List<String> project) {
        return ResponseEntity.ok(workers.workers(range.resolve(user().getName(), from, to, project)));
    }

    @Override
    public ResponseEntity<DashboardWorker> getDashboardWorker(String badgeNo) {
        return ResponseEntity.ok(workers.worker(user().getName(), badgeNo));
    }

    // BPA-142: the Time sheets block
    @Override
    public ResponseEntity<DashboardTimeSheets> getDashboardTimeSheets(LocalDate from, LocalDate to, List<String> project) {
        return ResponseEntity.ok(sheets.timeSheets(range.resolve(user().getName(), from, to, project), groups(user())));
    }

    // BPA-143, built under BPA-118 checkpoint 2: the page carries identity and totals; its nine sections are checkpoint 7
    @Override
    public ResponseEntity<DashboardProject> getDashboardProject(String projectRef) {
        return ResponseEntity.ok(projects.project(user().getName(), projectRef));
    }

    @Override
    public ResponseEntity<DashboardProjects> listDashboardProjects() {
        return ResponseEntity.ok(projects.list(user().getName()));
    }

    private static Authentication user() {
        return SecurityContextHolder.getContext().getAuthentication();
    }

    private static Set<String> groups(Authentication user) {
        return user.getAuthorities().stream().map(a -> a.getAuthority()).collect(Collectors.toSet());
    }

    /**
     * A Badge No. outside the contract's pattern is no Worker (ASSUMPTION of BPA-141: the contract lists no 400 for the detail). Only {@code badgeNo} carries a constraint on this controller; give any
     * later constraint on another parameter its own handler, or this one would answer it with "Worker not found".
     */
    @ExceptionHandler({ConstraintViolationException.class, HandlerMethodValidationException.class})
    ResponseEntity<ProblemDetail> badBadge(Exception e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Worker not found"));
    }

    @ExceptionHandler(ProjectNotAssignedException.class)
    ResponseEntity<ProblemDetail> notAssigned(ProjectNotAssignedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, e.getMessage()));
    }
}
