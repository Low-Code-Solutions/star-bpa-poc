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
        // BPA-148 (changed on purpose, 18 Dec 2026): /api/v1/workpacks is open to leadership since b119abc, so the second path is one that is not on its allow-list
        assertThat(statusFor("GET", "/api/v1/hour-journals", "leadership", "some-admin-group")).isEqualTo(403);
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

    /**
     * BPA-139: the two project reads of the dashboard family are on the allow-list. BPA-118 (decision of the Build Lead, 7 Dec 2026): the six persona reads join them, so they leave this list of
     * refused paths (the expectation changed, the look-alike paths are still refused).
     */
    @Test
    void BPA139_theAllowListGainsOnlyTheTwoProjectReads() throws Exception {
        assertThat(statusFor("GET", "/api/v1/me/dashboard/projects", "leadership")).isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/me/dashboard/projects/PRJ-139", "leadership")).isEqualTo(200);
        for (String refused : new String[] {"/api/v1/me/dashboard", "/api/v1/me/dashboard/",
                "/api/v1/me/dashboard/projects/", "/api/v1/me/dashboard/projects/PRJ-139/x", "/api/v1/me/dashboard/Projects", "/api/v1/me/dashboard/projectsx"}) {
            assertThat(statusFor("GET", refused, "leadership")).as(refused).isEqualTo(403);
        }
        assertThat(statusFor("POST", "/api/v1/me/dashboard/projects", "leadership")).isEqualTo(403);
        assertThat(statusFor("HEAD", "/api/v1/me/dashboard/projects", "leadership")).isEqualTo(403);
        assertThat(statusFor("GET", "/api/v1/me/dashboard/work", "supervisor")).as("another persona is never touched").isEqualTo(200);
    }

    /** BPA-118: the six persona reads and the Worker page are on the allow-list, GET only, exact paths. */
    @Test
    void BPA118_theAllowListGainsTheSixReadsAndTheWorkerPage() throws Exception {
        for (String read : new String[] {"work", "man-hours", "manpower", "time-sheets", "work-pack-hours", "workers"}) {
            assertThat(statusFor("GET", "/api/v1/me/dashboard/" + read, "leadership")).as(read).isEqualTo(200);
        }
        assertThat(statusFor("GET", "/api/v1/me/dashboard/workers/E1021", "leadership")).isEqualTo(200);
        assertThat(statusFor("GET", "/api/v1/me/dashboard/workers/E1021", "leadership", "some-admin-group")).as("an unknown group does not change the answer").isEqualTo(200);
    }

    /** BPA-118: look-alikes of the new paths stay refused: a trailing slash, a case change, an extra or empty segment, another method, a prefix or a suffix. */
    @Test
    void BPA118_lookAlikePathsOfTheSixReadsAreRefused() throws Exception {
        for (String refused : new String[] {"/api/v1/me/dashboard/work/", "/api/v1/me/dashboard/Work", "/api/v1/me/dashboard/WORK", "/api/v1/me/dashboard/man-hours/x",
                "/api/v1/me/dashboard/workers/", "/api/v1/me/dashboard/workers/a/b", "/api/v1/me/dashboard/workersx", "/api/v1/me/dashboard/xwork", "/api/v1/me/dashboard/work-packs",
                "/api/v1/me/dashboard/time-sheets/1", "/api/v1/me/dashboard/manpower/E1021", "/api/v2/me/dashboard/work", "/api/v1/me/dashboardwork"}) {
            assertThat(statusFor("GET", refused, "leadership")).as(refused).isEqualTo(403);
        }
        for (String method : new String[] {"POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}) {
            assertThat(statusFor(method, "/api/v1/me/dashboard/work", "leadership")).as(method).isEqualTo(403);
            assertThat(statusFor(method, "/api/v1/me/dashboard/workers/E1021", "leadership")).as(method + " on the Worker page").isEqualTo(403);
        }
    }

    /** BPA-118: the leadership-only test is one rule for the filter and the dashboard reads. */
    @Test
    void BPA118_leadershipOnlyMeansLeadershipAndNoOtherKnownGroup() {
        assertThat(PersonaSync.isLeadershipOnly(java.util.Set.of("leadership"))).isTrue();
        assertThat(PersonaSync.isLeadershipOnly(java.util.Set.of("leadership", "some-admin-group"))).isTrue();
        assertThat(PersonaSync.isLeadershipOnly(java.util.Set.of("leadership", "supervisor"))).isFalse();
        assertThat(PersonaSync.isLeadershipOnly(java.util.Set.of("supervisor"))).isFalse();
        assertThat(PersonaSync.isLeadershipOnly(java.util.Set.of())).isFalse();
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
