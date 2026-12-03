package io.github.jingxuhuan.medbox.bootstrap.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import jakarta.servlet.http.Cookie;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

class SessionAuthenticationFilterTest {
  private final AccountAuthentication authentication = mock(AccountAuthentication.class);
  private final SessionAuthenticationFilter filter = new SessionAuthenticationFilter(authentication);

  @Test
  void patientRoutesRequireBearerAndClearIdentityAfterUse() throws Exception {
    String path = "/api/v1/patients/" + UUID.randomUUID() + "/plans";
    var anonymous = new MockHttpServletRequest("GET", path);
    anonymous.setServletPath(path);
    var denied = new MockHttpServletResponse();
    filter.doFilter(anonymous, denied, (req, res) -> fail("Anonymous patient access"));
    assertEquals(401, denied.getStatus());
    var actor = new AuthenticatedActor(UUID.randomUUID(), UUID.randomUUID(), "Synthetic");
    when(authentication.authenticate("synthetic-token")).thenReturn(actor);
    var request = new MockHttpServletRequest("GET", path);
    request.setServletPath(path);
    request.addHeader("Authorization", "Bearer synthetic-token");
    filter.doFilter(request, new MockHttpServletResponse(), (req, res) ->
        assertEquals(actor, SecurityContextHolder.getContext().getAuthentication().getPrincipal()));
    assertNull(SecurityContextHolder.getContext().getAuthentication());
  }

  @Test
  void acceptsOnlyExplicitBearerAndClearsRequestIdentity() throws Exception {
    String token = "a".repeat(43);
    var actor = new AuthenticatedActor(UUID.randomUUID(), UUID.randomUUID(), "Synthetic");
    when(authentication.authenticate(token)).thenReturn(actor);
    var request = request();
    request.addHeader("Authorization", "bEaReR " + token);
    var response = new MockHttpServletResponse();
    var reached = new AtomicBoolean();

    filter.doFilter(request, response, (req, res) -> {
      reached.set(true);
      assertEquals(actor, SecurityContextHolder.getContext().getAuthentication().getPrincipal());
    });

    assertTrue(reached.get());
    assertNull(SecurityContextHolder.getContext().getAuthentication());
    assertEquals("no-store", response.getHeader("Cache-Control"));
  }

  @Test
  void cookieAndQueryParametersCannotAuthenticate() throws Exception {
    var request = request();
    request.setCookies(new Cookie("session", "a".repeat(43)));
    request.addParameter("access_token", "a".repeat(43));
    request.addParameter("actorId", UUID.randomUUID().toString());
    var response = new MockHttpServletResponse();

    filter.doFilter(request, response, (req, res) -> fail("Must not reach controller"));

    assertEquals(401, response.getStatus());
    assertTrue(response.getContentAsString().contains("INVALID_SESSION"));
    assertTrue(response.getContentAsString().contains("traceId"));
    verifyNoInteractions(authentication);
  }

  @Test
  void duplicateAuthorizationHeadersAreRejected() throws Exception {
    var request = request();
    request.addHeader("Authorization", "Bearer " + "a".repeat(43));
    request.addHeader("Authorization", "Bearer " + "b".repeat(43));
    var response = new MockHttpServletResponse();

    filter.doFilter(request, response, (req, res) -> fail("Must reject ambiguous credentials"));

    assertEquals(401, response.getStatus());
    verifyNoInteractions(authentication);
  }

  @Test
  void infrastructureFailureDoesNotLeakExceptionOrToken() throws Exception {
    var request = request();
    String token = "a".repeat(43);
    request.addHeader("Authorization", "Bearer " + token);
    when(authentication.authenticate(token))
        .thenThrow(new DataAccessResourceFailureException("private synthetic database details"));
    var response = new MockHttpServletResponse();

    filter.doFilter(request, response, (req, res) -> fail("Must fail closed"));

    assertEquals(503, response.getStatus());
    assertTrue(response.getContentAsString().contains("AUTHENTICATION_UNAVAILABLE"));
    assertFalse(response.getContentAsString().contains("private"));
    assertFalse(response.getContentAsString().contains(token));
  }

  @Test
  void deviceBindingPathsRequireExplicitBearerSession() throws Exception {
    for (String[] route :
        new String[][] {
          {"POST", "/api/v1/device-bindings/preview"},
          {"GET", "/api/v1/device-bindings/current"},
          {"GET", "/api/v1/device-bindings/confirmations/idem-1"},
          {"POST", "/api/v1/device-bindings/confirmations/idem-1/cancel"}
        }) {
      var req = new MockHttpServletRequest(route[0], route[1]);
      req.setServletPath(route[1]);
      var res = new MockHttpServletResponse();

      filter.doFilter(
          req, res, (r, s) -> fail("Unauthenticated request must fail closed: " + route[1]));
      assertEquals(401, res.getStatus());
      assertTrue(res.getContentAsString().contains("INVALID_SESSION"));
    }
    verifyNoInteractions(authentication);
  }

  private MockHttpServletRequest request() {
    var request = new MockHttpServletRequest("GET", "/api/v1/auth/me");
    request.setServletPath("/api/v1/auth/me");
    return request;
  }
}
