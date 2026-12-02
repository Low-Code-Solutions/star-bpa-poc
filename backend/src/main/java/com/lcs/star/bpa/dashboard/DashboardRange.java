package com.lcs.star.bpa.dashboard;

import com.lcs.star.bpa.scope.ProjectScope;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;

/**
 * The range and the projects of one dashboard read (BPA-138 contract, BPA-140). Dates are business dates in the injected clock's business zone (S9). Neither date: the open week,
 * Friday to Thursday, the rule of the portal's {@code openWeek} (ASSUMPTION, BPA-127). One date alone, or {@code from} after {@code to}: 400 (the one-date rule is an ASSUMPTION of
 * BPA-140). Projects: each one asked for must be the user's ({@link ProjectScope#require}, else 403); none asked for means every project of the user, which may be none.
 */
@Component
public class DashboardRange {

    /** The resolved range and projects. */
    public record Resolved(LocalDate from, LocalDate to, List<String> projects) {
    }

    private final Clock clock;
    private final ZoneId businessZone;
    private final ProjectScope projectScope;

    public DashboardRange(Clock clock, ZoneId businessZone, ProjectScope projectScope) {
        this.clock = clock;
        this.businessZone = businessZone;
        this.projectScope = projectScope;
    }

    public Resolved resolve(String username, LocalDate from, LocalDate to, List<String> project) {
        if ((from == null) != (to == null)) {
            throw bad("Give both dates, or neither");
        }
        if (from == null) {
            LocalDate today = LocalDate.ofInstant(clock.instant(), businessZone);
            int back = (today.getDayOfWeek().getValue() % 7 + 2) % 7; // days since the Friday on or before today (Sunday is 0)
            from = today.minusDays(back);
            to = from.plusDays(6);
        } else if (from.isAfter(to)) {
            throw bad("From date must not be after To date");
        }
        List<String> projects;
        if (project == null || project.isEmpty()) {
            projects = projectScope.projectsOf(username);
        } else {
            for (String p : project) {
                projectScope.require(username, p);
            }
            projects = project.stream().distinct().toList();
        }
        return new Resolved(from, to, projects);
    }

    static ErrorResponseException bad(String detail) {
        return new ErrorResponseException(HttpStatus.BAD_REQUEST, ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, detail), null);
    }
}
