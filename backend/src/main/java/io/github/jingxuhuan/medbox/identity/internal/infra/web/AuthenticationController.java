package io.github.jingxuhuan.medbox.identity.internal.infra.web;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException.Code;
import io.github.jingxuhuan.medbox.identity.external.LoginSession;
import io.github.jingxuhuan.medbox.identity.external.PasswordLoginCommand;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!local")
class AuthenticationController {
  private static final Logger LOG = LoggerFactory.getLogger(AuthenticationController.class);
  private final AccountAuthentication authentication;

  AuthenticationController(AccountAuthentication authentication) {
    this.authentication = authentication;
  }

  @PostMapping(value = "/api/v1/auth/login/password", consumes = "application/json")
  LoginSession login(@RequestBody Map<String, Object> body) {
    if (!body.keySet().equals(Set.of("username", "password"))
        || !(body.get("username") instanceof String username)
        || !(body.get("password") instanceof String password)) {
      throw new AuthenticationException(Code.INVALID_INPUT);
    }
    return authentication.login(new PasswordLoginCommand(username, password));
  }

  @GetMapping("/api/v1/auth/me")
  AuthenticatedActor me(Authentication principal) {
    return (AuthenticatedActor) principal.getPrincipal();
  }

  @PostMapping("/api/v1/auth/logout")
  ResponseEntity<Void> logout(@RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
    authentication.logout(authorization.substring(7));
    return ResponseEntity.noContent().build();
  }

  @ExceptionHandler(AuthenticationException.class)
  ResponseEntity<ErrorResponse> failure(AuthenticationException failure) {
    int status = switch (failure.code()) {
      case INVALID_INPUT, UNSUPPORTED_LOGIN_METHOD -> 400;
      case INVALID_CREDENTIALS, INVALID_SESSION -> 401;
    };
    return error(status, failure.code().name());
  }

  @ExceptionHandler({HttpMessageNotReadableException.class, IllegalArgumentException.class})
  ResponseEntity<ErrorResponse> invalidInput(Exception ignored) {
    return error(400, "INVALID_INPUT");
  }

  @ExceptionHandler({DataAccessException.class, TransactionException.class})
  ResponseEntity<ErrorResponse> unavailable(Exception ignored) {
    return error(503, "AUTHENTICATION_UNAVAILABLE");
  }

  private ResponseEntity<ErrorResponse> error(int status, String code) {
    UUID traceId = UUID.randomUUID();
    LOG.warn("Authentication request rejected: code={} traceId={}", code, traceId);
    return ResponseEntity.status(status).body(new ErrorResponse(code, traceId));
  }

  record ErrorResponse(String code, UUID traceId) {}
}
