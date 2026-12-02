package io.github.jingxuhuan.medbox.bootstrap.security;

import static org.junit.jupiter.api.Assertions.*;

import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "medbox.agent.enabled=false")
@ActiveProfiles("local")
class LocalAgentSecurityTest {
  private static final String PATH = "/api/v1/agent/medication-plans/extract";
  @Autowired FilterChainProxy security;

  @Test
  void forwardedLoopbackDoesNotAuthorizeRemoteClient() throws Exception {
    var request = request("203.0.113.10", "127.0.0.1");
    var response = new MockHttpServletResponse();
    var reached = new AtomicBoolean();
    security.doFilter(request, response, (req, res) -> reached.set(true));
    assertFalse(reached.get());
    assertEquals(403, response.getStatus());
  }

  @Test
  void actualLoopbackCanReachLocalHandlerRegardlessOfForwardedHeader() throws Exception {
    var response = new MockHttpServletResponse();
    var reached = new AtomicBoolean();
    security.doFilter(request("127.0.0.1", "203.0.113.10"), response,
        (req, res) -> reached.set(true));
    assertTrue(reached.get());
  }

  private MockHttpServletRequest request(String remote, String forwarded) {
    var request = new MockHttpServletRequest("POST", PATH);
    request.setServletPath(PATH);
    request.setRemoteAddr(remote);
    request.setContentType("application/json");
    request.addHeader("X-Forwarded-For", forwarded);
    return request;
  }
}
