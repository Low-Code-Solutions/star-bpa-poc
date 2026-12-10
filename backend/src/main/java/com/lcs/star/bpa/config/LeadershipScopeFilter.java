package com.lcs.star.bpa.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * BPA-122 (ADR 0005, BPA-118): a user whose only group is {@code leadership} (GM / CFO) may read the dashboard and nothing else. Every other path is 403 by default, so
 * an endpoint added later is refused without a rule: the per-group rules of {@link SecurityConfig} alone would leave the paths that are {@code authenticated()} (the
 * Work Packs reads, the master data, the task list) open to any logged-in user. The allow-list is the session and shell reads the portal needs to sign in and to
 * pick a project (ASSUMPTION, plan BPA-122 Q2), {@code GET /api/v1/dashboard/**} (BPA-117; no handler exists yet, so the path answers 404), the two project reads (BPA-139) and, since BPA-118
 * (decision of the Build Lead, 7 Dec 2026, without the Product Owner's approval; ADR 0005), the six persona dashboard reads and the Worker page, scoped to the user's projects. A user in another
 * BPA-148 (decision of the Build Lead, 10 Dec 2026, without the Product Owner's approval; ADR 0005): the read-only Work Pack reads, the list, the detail of one Work Pack and its History and open-tasks tabs, all scoped to the user's projects by the Work Pack service (BPA-79); the rest of the Work Pack family and every write stay refused.
 * A user in another
 * known group as well (one of {@link PersonaSync#GROUPS}) is not touched: that group's rules decide. A group the app does not know, such as an admin group, does not lift
 * the restriction (QA review: otherwise the default would fail open on group drift in Camunda or an identity provider).
 */
final class LeadershipScopeFilter extends OncePerRequestFilter {

    static final String LEADERSHIP = "leadership";

    private static final Set<String> SHELL_READS = Set.of("/api/v1/me", "/api/v1/business-date", "/api/v1/me/projects");
    private static final String DASHBOARD = "/api/v1/dashboard/**";
    /** BPA-139: the two project reads of the dashboard family (the Leadership Project list and page, BPA-143); nothing else under /api/v1/me/dashboard. */
    private static final String PROJECTS = "/api/v1/me/dashboard/projects";
    private static final Pattern PROJECT = Pattern.compile("/api/v1/me/dashboard/projects/[^/]+");
    /** BPA-118 (decision of the Build Lead, 7 Dec 2026): the six persona reads of the dashboard family and the Worker page, GET only, exact paths. */
    private static final Set<String> DASHBOARD_READS = Set.of("/api/v1/me/dashboard/work", "/api/v1/me/dashboard/man-hours", "/api/v1/me/dashboard/manpower",
            "/api/v1/me/dashboard/time-sheets", "/api/v1/me/dashboard/work-pack-hours", "/api/v1/me/dashboard/workers");
    private static final Pattern WORKER = Pattern.compile("/api/v1/me/dashboard/workers/[^/]+");
    /** BPA-148: the Work Packs list and the detail of one Work Pack, GET only (the Leadership Work Packs page). */
    private static final String WORKPACKS = "/api/v1/workpacks";
    private static final Pattern WORKPACK = Pattern.compile("/api/v1/workpacks/[^/]+(/history|/open-tasks)?");
    private static final AntPathMatcher PATHS = new AntPathMatcher();

    private final ObjectMapper json;

    LeadershipScopeFilter(ObjectMapper json) {
        this.json = json;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        if (isLeadershipOnly(SecurityContextHolder.getContext().getAuthentication()) && !allowed(request)) {
            SecurityConfig.problem(response, json, HttpStatus.FORBIDDEN, "Your groups do not allow this call, or the CSRF token is missing");
            return;
        }
        chain.doFilter(request, response);
    }

    private static boolean isLeadershipOnly(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return false;
        }
        return PersonaSync.isLeadershipOnly(authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet()));
    }

    private static boolean allowed(HttpServletRequest request) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        if ("GET".equals(method)) {
            return SHELL_READS.contains(path) || PATHS.match(DASHBOARD, path) || PROJECTS.equals(path) || PROJECT.matcher(path).matches()
                    || DASHBOARD_READS.contains(path) || WORKER.matcher(path).matches()
                    || WORKPACKS.equals(path) || WORKPACK.matcher(path).matches();
        }
        // logout, and a new login while a session is still held (the login itself is permitAll; without this a re-login would be refused)
        return "POST".equals(method) && ("/api/v1/auth/logout".equals(path) || "/api/v1/auth/login".equals(path));
    }
}
