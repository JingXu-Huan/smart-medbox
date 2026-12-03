package io.github.jingxuhuan.medbox.bootstrap.security;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.TransactionException;
import org.springframework.web.filter.OncePerRequestFilter;

/** Registered only in the dedicated stateless user-Bearer chains, never as a servlet filter bean. */
final class SessionAuthenticationFilter extends OncePerRequestFilter {
  private final AccountAuthentication authentication;

  SessionAuthenticationFilter(AccountAuthentication authentication) {
    this.authentication = authentication;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
    String method = request.getMethod();
    if ("OPTIONS".equalsIgnoreCase(method)) {
      chain.doFilter(request, response);
      return;
    }
    String path = request.getServletPath();
    boolean protectedPath =
        ("GET".equals(method) && "/api/v1/auth/me".equals(path))
            || ("POST".equals(method) && "/api/v1/auth/logout".equals(path))
            || path.startsWith("/api/v1/device-bindings/")
            || path.startsWith("/api/v1/patients/");
    if (!protectedPath) {
      chain.doFilter(request, response);
      return;
    }
    var headers = Collections.list(request.getHeaders(HttpHeaders.AUTHORIZATION));
    if (headers.size() != 1 || !headers.getFirst().regionMatches(true, 0, "Bearer ", 0, 7)) {
      AuthenticationErrorWriter.write(response, 401, "INVALID_SESSION");
      return;
    }
    AuthenticatedActor actor;
    try {
      actor = authentication.authenticate(headers.getFirst().substring(7));
    } catch (AuthenticationException invalidSession) {
      AuthenticationErrorWriter.write(response, 401, "INVALID_SESSION");
      return;
    } catch (DataAccessException | TransactionException unavailable) {
      AuthenticationErrorWriter.write(response, 503, "AUTHENTICATION_UNAVAILABLE");
      return;
    }
    var context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(
        UsernamePasswordAuthenticationToken.authenticated(actor, null, List.of()));
    SecurityContextHolder.setContext(context);
    try {
      chain.doFilter(request, response);
    } finally {
      SecurityContextHolder.clearContext();
    }
  }
}
