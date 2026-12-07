package com.lcs.star.bpa.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;
import java.util.Enumeration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * BPA-107: {@code POST /api/v1/auth/logout} answers 204 and ends the session whatever the Accept header says. The contract lists only problem+json
 * bodies (for 401 and 403), so the generated mapping accepts only {@code application/problem+json} and a client asking for {@code application/json}
 * (a common default) got 406 before the controller ran, while its session stayed open until the idle expiry (S27). The 204 has no body, so there is
 * nothing to negotiate: for this one request the Accept header is read as any type. The CSRF check, the session rules and the contract are unchanged.
 */
final class LogoutAcceptFilter extends OncePerRequestFilter {

    static final String PATH = "/api/v1/auth/logout";

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equals(request.getMethod()) || !PATH.equals(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        chain.doFilter(new AnyAccept(request), response);
    }

    /** The request with its Accept header replaced by {@code *}{@code /*}; every other header is as sent. */
    private static final class AnyAccept extends HttpServletRequestWrapper {

        AnyAccept(HttpServletRequest request) {
            super(request);
        }

        @Override
        public String getHeader(String name) {
            return HttpHeaders.ACCEPT.equalsIgnoreCase(name) ? "*/*" : super.getHeader(name);
        }

        @Override
        public Enumeration<String> getHeaders(String name) {
            return HttpHeaders.ACCEPT.equalsIgnoreCase(name) ? Collections.enumeration(java.util.List.of("*/*")) : super.getHeaders(name);
        }
    }
}
