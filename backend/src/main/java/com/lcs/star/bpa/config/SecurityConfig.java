package com.lcs.star.bpa.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lcs.star.bpa.adapter.CamundaIdentityClient;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Login, sessions, CSRF and the backend's group checks (S5, S6, S26, S27; ADR 0005). React only hides what a user cannot use;
 * this is where it is enforced (403). No form login and no basic auth on the app: {@code POST /api/v1/auth/login} starts the
 * session (AuthController).
 */
@Configuration
public class SecurityConfig {

    /** Process start from the portal: actor {@code time-method-analyst} (D52, 09 S20; BPA-43 Q6). */
    static final String TIME_METHOD_ANALYST = "time-method-analyst";

    /** Reads the Project Hour Journal Header (BPA-7). */
    static final String PPC_TEAM = "ppc-team";
    static final String PROJECT_MANAGER = "project-manager";
    static final String COST_CONTROLLER = "cost-controller";

    /** Read the Workpack print (BPA-10; with the Analyst; groups ASSUMPTION in the story). */
    static final String PRODUCTION_PLANNER = "production-planner";
    static final String PRODUCTION_TEAM = "production-team";

    /** Reads the Project Hour Journal Lines with the PPC Team (BPA-14) and alone the Digital Time sheets (BPA-15); groups ASSUMPTION in the stories, 09 S6. */
    static final String SUPERVISOR = "supervisor";
    static final String TIMEKEEPER = "timekeeper";
    static final String PRODUCTION_SUPERVISOR = "production-supervisor";

    /** The mock D365 Document Control event (BPA-16; 09 S28): open, and exempt from the CSRF check. */
    static final String DRAWING_REVISIONS = "/api/v1/drawing-revisions";

    @Bean
    SecurityFilterChain api(HttpSecurity http, ObjectMapper json) throws Exception {
        http
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                        // BPA-16 (09 S28; contract security: []): the mock D365 DrawingRevised event has no session, group or API key. Only the POST;
                        // any other method on the path still needs a login.
                        .requestMatchers(HttpMethod.POST, DRAWING_REVISIONS).permitAll()
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        // Error dispatches keep their own status instead of turning into a 401 for anonymous callers.
                        .requestMatchers("/error").permitAll()
                        // BPA-122 (BPA-117, BPA-118): the dashboard reads are the leadership group's only; every other group is 403, also while no handler exists. The other direction (leadership
                        // may call nothing else) is LeadershipScopeFilter.
                        .requestMatchers("/api/v1/dashboard/**").hasAuthority(LeadershipScopeFilter.LEADERSHIP)
                        // BPA-139 (BPA-138 contract): the Leadership Project list and page are the leadership group's only; every other group is 403 on them, also while no handler exists (BPA-143).
                        .requestMatchers("/api/v1/me/dashboard/projects", "/api/v1/me/dashboard/projects/*").hasAuthority(LeadershipScopeFilter.LEADERSHIP)
                        // BPA-140 (BPA-138 contract x-groups): the Work Pack counts are read by every group that may use the dashboard, leadership included since BPA-118 (the filter let nothing else of it
                        // through before); the two hours reads by the ten groups below, so project-engineer and production-team are 403.
                        .requestMatchers(HttpMethod.GET, "/api/v1/me/dashboard/work").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/me/dashboard/man-hours", "/api/v1/me/dashboard/work-pack-hours")
                                .hasAnyAuthority("time-method-analyst", "production-planner", "workpack-owner", "supervisor", "timekeeper", "production-supervisor", "ppc-team",
                                        "project-manager", "cost-controller", LeadershipScopeFilter.LEADERSHIP)
                        // BPA-142 (BPA-138 contract x-groups): the Time sheets block is the six groups below (leadership since BPA-118); the rest are 403.
                        .requestMatchers(HttpMethod.GET, "/api/v1/me/dashboard/time-sheets")
                                .hasAnyAuthority("production-team", "supervisor", "timekeeper", "production-supervisor", "ppc-team", LeadershipScopeFilter.LEADERSHIP)
                        // BPA-141 (BPA-138 contract x-groups): Manpower, the Workers list and the Worker page are the eight groups below (leadership since BPA-118); the rest are 403.
                        .requestMatchers(HttpMethod.GET, "/api/v1/me/dashboard/manpower", "/api/v1/me/dashboard/workers", "/api/v1/me/dashboard/workers/*")
                                .hasAnyAuthority("production-planner", "production-team", "supervisor", "timekeeper", "production-supervisor", "ppc-team", "project-manager",
                                        LeadershipScopeFilter.LEADERSHIP)
                        .requestMatchers(HttpMethod.POST, "/api/v1/workpacks").hasAuthority(TIME_METHOD_ANALYST)
                        // BPA-72: the Work Packs list is read by every logged-in group (Jira decision 12 Nov 2026); read only, no project scope until BPA-79.
                        .requestMatchers(HttpMethod.GET, "/api/v1/workpacks").authenticated()
                        // BPA-7 (D22): the Header is read by the PPC Team and the Analyst (groups ASSUMPTION in the story).
                        .requestMatchers(HttpMethod.GET, "/api/v1/hour-journal-headers").hasAnyAuthority(PPC_TEAM, TIME_METHOD_ANALYST)
                        // BPA-148 (Build Lead, 17 Dec 2026): the Hour Journal list (one row per Work Pack) is the PPC Team's; every method, so HEAD cannot skip the rule.
                        .requestMatchers("/api/v1/hour-journals").hasAuthority(PPC_TEAM)
                        // BPA-10: the Workpack print and the list the portal shows are read by the Analyst, the Planner and the
                        // Production Team (groups ASSUMPTION in the story); the backend answers 403 for anyone else (09 S6).
                        // Every method, not only GET: a HEAD request is served by the GET handler and must not skip the rule.
                        .requestMatchers("/api/v1/workpacks/*/print", "/api/v1/workpack-prints")
                                .hasAnyAuthority(TIME_METHOD_ANALYST, PRODUCTION_PLANNER, PRODUCTION_TEAM)
                        // BPA-12: the Worker assignment upload, its result and the template are the Production Team's (D58, 09 S6; group
                        // ASSUMPTION in the story), every method, so HEAD cannot skip the rule (the BPA-10 lesson).
                        .requestMatchers("/api/v1/assignment-files", "/api/v1/assignment-files/**").hasAuthority(PRODUCTION_TEAM)
                        // BPA-14 (D39): the Lines are read by the PPC Team and the Supervisor (groups ASSUMPTION in the story); the backend answers
                        // 403 for anyone else (09 S6). Every method, so a HEAD request cannot skip the rule (the BPA-10 lesson).
                        .requestMatchers("/api/v1/hour-journal-lines").hasAnyAuthority(PPC_TEAM, SUPERVISOR)
                        // BPA-15: the Digital Time sheets are read by the Supervisor only (group ASSUMPTION in the story; no department or project
                        // scope, BPA-44); 403 for anyone else (09 S6). Every method, so a HEAD request cannot skip the rule.
                        // BPA-145 (decision of Ahsan, Build Lead, 9 Dec 2026, without the Product Owner's approval): the Production Team reads the list too, because its Book hours
                        // screen lists the time sheets before it books a line. This closes the contradiction of BPA-50 plan Q7; every other persona stays 403 (BPA-15).
                        .requestMatchers("/api/v1/digital-timesheets").hasAnyAuthority(SUPERVISOR, PRODUCTION_TEAM)
                        // BPA-50 (C-E2-5): hour lines are booked by the Supervisor and by a Production Team member (FRD-7 §7.5.6, FRD-5-12 §5.12.4). The time
                        // sheet list above is read by the Production Team too since BPA-145, so the BPA-50 contradiction (plan Q7) is closed.
                        // Every method; one segment for the id.
                        .requestMatchers("/api/v1/digital-timesheets/*/lines", "/api/v1/digital-timesheet-lines/*").hasAnyAuthority(SUPERVISOR, PRODUCTION_TEAM)
                        // BPA-49: the one-off start of a timesheet process is the PPC Team's (group ASSUMPTION in the story); every method (the BPA-10 lesson).
                        .requestMatchers("/api/v1/timesheet-processes").hasAuthority(PPC_TEAM)
                        // BPA-52 (C-E2-5): the time sheet upload, its result and its template are the Supervisor's and a Production Team member's (the
                        // Jira SOR Notes say "403 outside supervisor", the Gherkin lets production-team upload); every method, so HEAD cannot skip it.
                        .requestMatchers("/api/v1/timesheet-files", "/api/v1/timesheet-files/**").hasAnyAuthority(SUPERVISOR, PRODUCTION_TEAM)
                        // BPA-53: the Timekeeper amends a sent line and reads the submission; every method (the BPA-10 lesson). Listed before the
                        // lines rule: "digital-timesheet-lines/*" matches one segment, so "/{id}/amendments" is not caught by it.
                        .requestMatchers("/api/v1/digital-timesheet-lines/*/amendments").hasAuthority(TIMEKEEPER)
                        // BPA-56, BPA-57: the Production Supervisor and the PPC Team read the submission too, but do not amend hours (Jira: "does not edit hours")
                        .requestMatchers("/api/v1/hours-submissions/**").hasAnyAuthority(TIMEKEEPER, PRODUCTION_SUPERVISOR, PPC_TEAM)
                        // BPA-58: only the PPC Team downloads the weekly FMS hours file (agreed 10 Nov 2026 (a))
                        .requestMatchers("/api/v1/fms-hours-exports", "/api/v1/fms-hours-exports/**").hasAuthority(PPC_TEAM) // BPA-148: the list too
                        // BPA-77: any logged-in group reads its own projects and the master data of one of them (the scope rule is ProjectScope, 403 for a project that is not the user's). Listed before the PPC Team's
                        // /api/v1/projects matcher below so that a later widening of that one to /** cannot lock the users out.
                        .requestMatchers("/api/v1/me/projects", "/api/v1/projects/*/master-data").authenticated()
                        // BPA-76: only the PPC Team lists the portal users and the projects and assigns or removes a user's projects (every method; ASSUMPTION, Jira gives no group rule beyond "PPC Team can assign")
                        .requestMatchers("/api/v1/users", "/api/v1/users/**", "/api/v1/projects").hasAuthority(PPC_TEAM)
                        // BPA-59: only the PPC Team uploads the weekly completion report and reads its result
                        .requestMatchers("/api/v1/completion-reports/**", "/api/v1/completion-reports").hasAuthority(PPC_TEAM)
                        // BPA-83: only the Project Manager reopens a Locked week (every method, so HEAD cannot skip the rule); before the BPA-60 rule below, which lets the PPC Team in
                        .requestMatchers("/api/v1/progress-periods/*/reopen").hasAuthority(PROJECT_MANAGER)
                        // BPA-64: the Cost Controller and the Project Manager read the week's CBS actuals (delta section 7); before the BPA-60 rule below
                        .requestMatchers("/api/v1/progress-periods/*/cbs-actuals").hasAnyAuthority(COST_CONTROLLER, PROJECT_MANAGER)
                        // BPA-147: the live stream, the bell and chat are any logged-in persona's own (the paths are the session user's); a leadership-only user is refused by LeadershipScopeFilter. Every method, so HEAD cannot skip it.
                        .requestMatchers("/api/v1/me/stream", "/api/v1/me/bell", "/api/v1/me/bell/**", "/api/v1/chat/**", "/api/v1/workpacks/*/chat", "/api/v1/workpacks/*/chat/**").authenticated()
                        // BPA-65: any logged-in persona may ask for its own variance alerts (the list is the session user's only); a persona with none gets an empty list, not a 403
                        .requestMatchers("/api/v1/me/variance-alerts").authenticated()
                        // BPA-62: the PPC Team and the Cost Controller read the week's Earned man-hours (delta section 7), and (BPA-66) the Project Manager, for the Approve weekly progress screen; before the BPA-60 rule below, which keeps the Cost Controller out of the Work Packs
                        .requestMatchers("/api/v1/progress-periods/*/earned-manhours").hasAnyAuthority(PPC_TEAM, COST_CONTROLLER, PROJECT_MANAGER)
                        // BPA-60: the PPC Team and the Project Manager read the week's Work Packs for the completion % approval (delta section 7)
                        .requestMatchers("/api/v1/progress-periods/**").hasAnyAuthority(PPC_TEAM, PROJECT_MANAGER)
                        .anyRequest().authenticated())
                // S26: token in the XSRF-TOKEN cookie (readable by React), sent back as X-XSRF-TOKEN on every state-changing call,
                // the login included. The plain handler lets React send the cookie value unchanged.
                .csrf(csrf -> csrf
                        // BPA-16 (S28): with no session there is nothing for CSRF to protect; exempt this one POST path and no other.
                        .ignoringRequestMatchers(PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, DRAWING_REVISIONS))
                        .csrfTokenRepository(csrfTokenRepository())
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
                .addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
                // BPA-107: logout is 204 whatever the Accept header (the generated mapping accepts only problem+json); see LogoutAcceptFilter
                .addFilterBefore(new LogoutAcceptFilter(), CsrfFilter.class)
                // BPA-122: a leadership-only user is refused everything but the shell reads and the dashboard; after the session is loaded, before the path rules
                .addFilterAfter(new LeadershipScopeFilter(json), SecurityContextHolderFilter.class)
                .securityContext(context -> context.securityContextRepository(securityContextRepository()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
                .requestCache(cache -> cache.disable())
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, e) ->
                                problem(response, json, HttpStatus.UNAUTHORIZED, "Not logged in, or the session has expired"))
                        .accessDeniedHandler((request, response, e) ->
                                problem(response, json, HttpStatus.FORBIDDEN, "Your groups do not allow this call, or the CSRF token is missing")));
        return http.build();
    }

    @Bean
    CsrfTokenRepository csrfTokenRepository() {
        return CookieCsrfTokenRepository.withHttpOnlyFalse();
    }

    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    CamundaIdentityClient camundaIdentityClient(@Value("${bpa.camunda.rest-url}") String restUrl) {
        return new CamundaIdentityClient(restUrl);
    }

    static void problem(HttpServletResponse response, ObjectMapper json, HttpStatus status, String detail) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), ProblemDetail.forStatusAndDetail(status, detail));
    }

    /** Loads the deferred CSRF token on every request so the XSRF-TOKEN cookie is set before React's first POST. */
    private static final class CsrfCookieFilter extends OncePerRequestFilter {
        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            CsrfToken token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
            if (token != null) {
                token.getToken();
            }
            chain.doFilter(request, response);
        }
    }
}
