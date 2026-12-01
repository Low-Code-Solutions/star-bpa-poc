package com.lcs.star.bpa.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.ServletException;
import java.io.IOException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * BPA-122, QA review: the edge behaviour of {@link LeadershipScopeFilter}, without a server. A session's authorities are all the Camunda groups of the user. The filter
 * restricts a user who is in leadership and in no other group the app knows (a group outside {@link PersonaSync#GROUPS}, such as an admin group, does not lift the
 * restriction: otherwise the "403 by default" would fail open on group drift). The method and path checks fail closed.
 */
class LeadershipScopeFilterTest {

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void BPA122_aLeadershipUserInAnUnknownGroupIsStillRestricted() throws Exception {
        assertThat(statusFor("GET", "/api/v1/tasks", "leadership", "some-admin-group")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/workpacks", "leadership", "some-admin-group")).isEqualTo(403);
    }

    @Test
    void BPA122_aLeadershipUserWhoIsAlsoInAKnownGroupIsLeftToThatGroupsRules() throws Exception {
        assertThat(statusFor("GET", "/api/v1/tasks", "leadership", "supervisor")).isEqualTo(200);
    }

    @Test
    void BPA122_anotherPersonaIsNeverTouched() throws Exception {
        assertThat(statusFor("GET", "/api/v1/tasks", "supervisor")).isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/workpacks", "ppc-team")).isEqualTo(200);
    }

    @Test
    void BPA122_theShellReadsLogoutAndLoginAreAllowed() throws Exception {
        assertThat(statusFor("GET", "/api/v1/me", "leadership")).isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/business-date", "leadership")).isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/me/projects", "leadership")).isEqualTo(200);
        assertThat(statusFor("POST", "/api/v1/auth/logout", "leadership")).isEqualTo(200);
        assertThat(statusFor("POST", "/api/v1/auth/login", "leadership")).as("a re-login with a session still held").isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/dashboard/weeks", "leadership")).isEqualTo(200);
    }

    @Test
    void BPA122_otherMethodsAndLookAlikePathsAreRefused() throws Exception {
        assertThat(statusFor("HEAD", "/api/v1/me", "leadership")).isEqualTo(403);
        assertThat(statusFor("OPTIONS", "/api/v1/dashboard/weeks", "leadership")).isEqualTo(403);
        assertThat(statusFor("POST", "/api/v1/dashboard/weeks", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/me/", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/me/projects/PRJ-139", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/API/V1/ME", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/Dashboard/weeks", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/dashboardx", "leadership")).isEqualTo(403);
    }

    /** BPA-139: the allow-list gains the two project reads of the dashboard family and nothing else under /api/v1/me/dashboard. */
    @Test
    void BPA139_theAllowListGainsOnlyTheTwoProjectReads() throws Exception {
        assertThat(statusFor("GET", "/api/v1/me/dashboard/projects", "leadership")).isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/me/dashboard/projects/PRJ-139", "leadership")).isEqualTo(200);
        for (String refused : new String[] {"/api/v1/me/dashboard/work", "/api/v1/me/dashboard/man-hours", "/api/v1/me/dashboard/manpower", "/api/v1/me/dashboard/time-sheets",
                "/api/v1/me/dashboard/work-pack-hours", "/api/v1/me/dashboard/workers", "/api/v1/me/dashboard/workers/E1021", "/api/v1/me/dashboard", "/api/v1/me/dashboard/",
                "/api/v1/me/dashboard/projects/", "/api/v1/me/dashboard/projects/PRJ-139/x", "/api/v1/me/dashboard/Projects", "/api/v1/me/dashboard/projectsx"}) {
            assertThat(statusFor("GET", refused, "leadership")).as(refused).isEqualTo(403);
        }
        assertThat(statusFor("POST", "/api/v1/me/dashboard/projects", "leadership")).isEqualTo(403);
        assertThat(statusFor("HEAD", "/api/v1/me/dashboard/projects", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/me/dashboard/work", "supervisor")).as("another persona is never touched").isEqualTo(200);
    }

    @Test
    void BPA122_aCallWithNoSessionIsNotTouched() throws Exception {
        SecurityContextHolder.clearContext();
        MockHttpServletResponse response = new MockHttpServletResponse();
        new LeadershipScopeFilter(new ObjectMapper()).doFilter(new MockHttpServletRequest("GET", "/api/v1/tasks"), response, new MockFilterChain());
        assertThat(response.getStatus()).isEqualTo(200); // the path rules answer 401 for it
    }

    private static int statusFor(String method, String path, String... groups) throws ServletException, IOException {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("user", "n/a", groups));
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        request.setRequestURI(path);
        MockHttpServletResponse response = new MockHttpServletResponse();
        new LeadershipScopeFilter(new ObjectMapper()).doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }
}
