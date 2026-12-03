package io.github.jingxuhuan.medbox.bootstrap.web;

import io.github.jingxuhuan.medbox.device.external.DeviceManagementRejected;
import io.github.jingxuhuan.medbox.event.external.FollowUpRejected;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.prescription.external.PlanRejected;
import io.github.jingxuhuan.medbox.report.external.ReportRejected;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackages = {
    "io.github.jingxuhuan.medbox.prescription.internal.infra.web",
    "io.github.jingxuhuan.medbox.event.internal.infra.web",
    "io.github.jingxuhuan.medbox.report.internal.infra.web"
})
class ManagementErrorAdvice {
  @ExceptionHandler({PlanRejected.class, FollowUpRejected.class, ReportRejected.class, DeviceManagementRejected.class})
  ResponseEntity<Map<String, String>> business(RuntimeException error) {
    String code = error.getMessage();
    int status = switch (code) {
      case "PLAN_NOT_FOUND", "ISSUE_NOT_FOUND" -> 404;
      case "IDEMPOTENCY_CONFLICT", "REVISION_CONFLICT", "BINDING_CHANGED", "ISSUE_ALREADY_RESOLVED",
          "SLOT_CONFLICT", "TIMEZONE_CONFLICT" -> 409;
      default -> 400;
    };
    return error(status, code);
  }
  @ExceptionHandler(AuthorizationException.class)
  ResponseEntity<Map<String, String>> authorization(AuthorizationException error) {
    return error(error.code() == AuthorizationException.Code.ACCOUNT_INACTIVE ? 401 : 403, error.code().name());
  }
  @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
      ServletRequestBindingException.class, IllegalArgumentException.class})
  ResponseEntity<Map<String, String>> invalid(Exception error) { return error(400, "INVALID_INPUT"); }
  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<Map<String, String>> conflict(DataIntegrityViolationException error) { return error(409, "WRITE_CONFLICT"); }
  @ExceptionHandler({DataAccessException.class, TransactionException.class})
  ResponseEntity<Map<String, String>> unavailable(Exception error) { return error(503, "STORAGE_UNAVAILABLE"); }
  @ExceptionHandler(Exception.class)
  ResponseEntity<Map<String, String>> unexpected(Exception failure) { return error(500, "INTERNAL_ERROR"); }

  static ResponseEntity<Map<String, String>> error(int status, String code) {
    return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
        .body(Map.of("code", code, "traceId", UUID.randomUUID().toString()));
  }
}
