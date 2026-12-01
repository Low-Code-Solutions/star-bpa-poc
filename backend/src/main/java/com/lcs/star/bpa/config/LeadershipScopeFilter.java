package com.lcs.star.bpa.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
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
 * pick a project (ASSUMPTION, plan BPA-122 Q2) and {@code GET /api/v1/dashboard/**} (BPA-117; no handler exists yet, so the path answers 404). A user in another
 * group as well is not touched: the other groups' rules decide.
 */
final class LeadershipScopeFilter extends OncePerRequestFilter {

    static final String LEADERSHIP = "leadership";

    private static final Set<String> SHELL_READS = Set.of("/api/v1/me", "/api/v1/business-date", "/api/v1/me/projects");
    private static final String DASHBOARD = "/api/v1/dashboard/**";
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
        if (authentication == null || !authentication.isAuthenticated() || authentication.getAuthorities().isEmpty()) {
            return false;
        }
        return authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).allMatch(LEADERSHIP::equals);
    }

    private static boolean allowed(HttpServletRequest request) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        if ("GET".equals(method)) {
            return SHELL_READS.contains(path) || PATHS.match(DASHBOARD, path);
        }
        return "POST".equals(method) && "/api/v1/auth/logout".equals(path);
    }
}
