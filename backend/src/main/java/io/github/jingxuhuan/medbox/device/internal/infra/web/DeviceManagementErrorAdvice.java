package io.github.jingxuhuan.medbox.device.internal.infra.web;

import io.github.jingxuhuan.medbox.device.external.DeviceManagementRejected;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = DeviceManagementController.class)
class DeviceManagementErrorAdvice {
  @ExceptionHandler(DeviceManagementRejected.class)
  ResponseEntity<Map<String, String>> business(DeviceManagementRejected failure) {
    return error("REVISION_CONFLICT".equals(failure.getMessage()) ? 409 : 400, failure.getMessage());
  }
  @ExceptionHandler(AuthorizationException.class)
  ResponseEntity<Map<String, String>> authorization(AuthorizationException failure) {
    return error(failure.code() == AuthorizationException.Code.ACCOUNT_INACTIVE ? 401 : 403, failure.code().name());
  }
  @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
      ServletRequestBindingException.class, IllegalArgumentException.class})
  ResponseEntity<Map<String, String>> invalid(Exception failure) { return error(400, "INVALID_INPUT"); }
  @ExceptionHandler({DataAccessException.class, TransactionException.class})
  ResponseEntity<Map<String, String>> unavailable(Exception failure) { return error(503, "STORAGE_UNAVAILABLE"); }
  @ExceptionHandler(Exception.class)
  ResponseEntity<Map<String, String>> unexpected(Exception failure) { return error(500, "INTERNAL_ERROR"); }
  private static ResponseEntity<Map<String, String>> error(int status, String code) {
    return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
        .body(Map.of("code", code, "traceId", UUID.randomUUID().toString()));
  }
}
