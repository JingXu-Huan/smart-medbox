package io.github.jingxuhuan.medbox.identity.internal.infra.web;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import io.github.jingxuhuan.medbox.identity.external.AccountContext;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedLogin;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException.Code;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.identity.external.CurrentAccountProfile;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import io.github.jingxuhuan.medbox.identity.external.PasswordLoginCommand;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataAccessException;
import org.springframework.http.CacheControl;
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
  private final ObjectAuthorization authorization;

  AuthenticationController(
      AccountAuthentication authentication, ObjectAuthorization authorization) {
    this.authentication = authentication;
    this.authorization = authorization;
  }

  @PostMapping(value = "/api/v1/auth/login/password", consumes = "application/json")
  ResponseEntity<AuthenticatedLogin> login(@RequestBody Map<String, Object> body) {
    if (!body.keySet().equals(Set.of("username", "password"))
        || !(body.get("username") instanceof String username)
        || !(body.get("password") instanceof String password)) {
      throw new AuthenticationException(Code.INVALID_INPUT);
    }
    AuthenticatedLogin result =
        authentication.loginWithContext(new PasswordLoginCommand(username, password));
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
  }

  @GetMapping("/api/v1/auth/me")
  ResponseEntity<CurrentAccountProfile> me(Authentication principal) {
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    AccountContext context = authorization.loadAccountContext(actor.actorId());
    CurrentAccountProfile profile =
        new CurrentAccountProfile(
            actor.actorId(),
            actor.sessionId(),
            context.displayName(),
            context.roles(),
            context.permissions(),
            context.patients());
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(profile);
  }

  @PostMapping("/api/v1/auth/logout")
  ResponseEntity<Void> logout(@RequestHeader(HttpHeaders.AUTHORIZATION) String authorizationHeader) {
    authentication.logout(authorizationHeader.substring(7));
    return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
  }

  @ExceptionHandler(AuthenticationException.class)
  ResponseEntity<ErrorResponse> failure(AuthenticationException failure) {
    int status = switch (failure.code()) {
      case INVALID_INPUT, UNSUPPORTED_LOGIN_METHOD -> 400;
      case INVALID_CREDENTIALS, INVALID_SESSION -> 401;
    };
    return error(status, failure.code().name());
  }

  @ExceptionHandler(AuthorizationException.class)
  ResponseEntity<ErrorResponse> authorizationFailure(AuthorizationException failure) {
    int status = switch (failure.code()) {
      case ACCOUNT_INACTIVE -> 401;
      case FORBIDDEN -> 403;
    };
    String code = failure.code() == AuthorizationException.Code.ACCOUNT_INACTIVE
        ? "INVALID_SESSION"
        : "ACCESS_DENIED";
    return error(status, code);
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
    return ResponseEntity.status(status)
        .cacheControl(CacheControl.noStore())
        .body(new ErrorResponse(code, traceId));
  }

  record ErrorResponse(String code, UUID traceId) {}
}
