package io.github.jingxuhuan.medbox.bootstrap.security;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;

final class AuthenticationErrorWriter {
  private static final Logger LOG = LoggerFactory.getLogger(AuthenticationErrorWriter.class);

  private AuthenticationErrorWriter() {}

  static void write(HttpServletResponse response, int status, String code) throws IOException {
    UUID traceId = UUID.randomUUID();
    LOG.warn("Authentication filter rejected request: code={} traceId={}", code, traceId);
    response.setStatus(status);
    response.setContentType("application/json");
    response.setCharacterEncoding("UTF-8");
    response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
    if (status == 401) response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
    response.getWriter().write("{\"code\":\"" + code + "\",\"traceId\":\"" + traceId + "\"}");
  }
}
