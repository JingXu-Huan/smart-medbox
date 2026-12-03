package io.github.jingxuhuan.medbox.device.internal.infra.web;

import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.BindingPreviewView;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.ClaimedDeviceTokenView;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.ConfirmationStatusView;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.ConfirmedBindingView;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.CreatedPairingSession;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.CurrentBindingEnvelope;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.PairingStatusView;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.UnboundDeviceView;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService.WsTicketView;
import io.github.jingxuhuan.medbox.device.internal.domain.ConflictType;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException.Code;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import jakarta.servlet.http.HttpServletRequest;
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
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@Profile("!local")
class DevicePairingController {
  private static final Logger LOG = LoggerFactory.getLogger(DevicePairingController.class);
  private static final Set<String> CREATE_KEYS =
      Set.of("deviceId", "deviceKind", "kind", "deviceModel", "model", "slotCount");
  private static final Set<String> PREVIEW_KEYS = Set.of("patientId", "pairingInput");
  private static final Set<String> CONFIRM_KEYS =
      Set.of("patientId", "pairingInput", "confirmRebind");
  private static final Set<String> CANCEL_CONFIRMATION_KEYS = Set.of("patientId");

  private final DevicePairingService pairingService;

  DevicePairingController(DevicePairingService pairingService) {
    this.pairingService = pairingService;
  }

  @PostMapping(value = "/api/v1/device-pairing/sessions", consumes = "application/json")
  ResponseEntity<CreatedPairingSession> createSession(
      @RequestBody(required = false) Map<String, Object> body, HttpServletRequest request) {
    Map<String, Object> payload = body == null ? Map.of() : body;
    if (!CREATE_KEYS.containsAll(payload.keySet())) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    String deviceId = optionalString(payload, "deviceId");
    String kind = optionalString(payload, "deviceKind");
    if (kind == null) kind = optionalString(payload, "kind");
    String model = optionalString(payload, "deviceModel");
    if (model == null) model = optionalString(payload, "model");
    Integer slotCount = optionalInteger(payload, "slotCount");
    CreatedPairingSession created =
        pairingService.createSession(deviceId, kind, model, slotCount, request.getRemoteAddr());
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(created);
  }

  @GetMapping("/api/v1/device-pairing/sessions/{id}/status")
  ResponseEntity<PairingStatusView> status(
      @PathVariable("id") UUID pairingId,
      @RequestHeader(value = "X-Pairing-Claim", required = false) String claimToken) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.getSessionStatus(pairingId, claimToken));
  }

  @PostMapping("/api/v1/device-pairing/sessions/{id}/cancel")
  ResponseEntity<PairingStatusView> cancel(
      @PathVariable("id") UUID pairingId,
      @RequestHeader(value = "X-Pairing-Claim", required = false) String claimToken) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.cancelSession(pairingId, claimToken));
  }

  @PostMapping("/api/v1/device-pairing/sessions/{id}/claim")
  ResponseEntity<ClaimedDeviceTokenView> claim(
      @PathVariable("id") UUID pairingId,
      @RequestHeader(value = "X-Pairing-Claim", required = false) String claimToken) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.claimDeviceToken(pairingId, claimToken));
  }

  @PostMapping(value = "/api/v1/device-bindings/preview", consumes = "application/json")
  ResponseEntity<BindingPreviewView> preview(
      Authentication principal, @RequestBody Map<String, Object> body) {
    if (!body.keySet().equals(PREVIEW_KEYS)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    UUID patientId = requiredUuid(body, "patientId");
    String pairingInput = requiredString(body, "pairingInput");
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.previewBinding(actor, patientId, pairingInput));
  }

  @PostMapping(value = "/api/v1/device-bindings/confirm", consumes = "application/json")
  ResponseEntity<ConfirmedBindingView> confirm(
      Authentication principal,
      @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
      @RequestBody Map<String, Object> body) {
    if (!CONFIRM_KEYS.containsAll(body.keySet())
        || !body.containsKey("patientId")
        || !body.containsKey("pairingInput")) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    UUID patientId = requiredUuid(body, "patientId");
    String pairingInput = requiredString(body, "pairingInput");
    boolean confirmRebind = optionalBoolean(body, "confirmRebind");
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(
            pairingService.confirmBinding(
                actor, idempotencyKey, patientId, pairingInput, confirmRebind));
  }

  @GetMapping("/api/v1/device-bindings/current")
  ResponseEntity<CurrentBindingEnvelope> currentBinding(
      Authentication principal, @RequestParam("patientId") UUID patientId) {
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.getCurrentBinding(actor, patientId));
  }

  @GetMapping("/api/v1/device-bindings/confirmations/{idempotencyKey}")
  ResponseEntity<ConfirmationStatusView> confirmationStatus(
      Authentication principal,
      @PathVariable("idempotencyKey") String idempotencyKey,
      @RequestParam("patientId") UUID patientId) {
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.getConfirmationStatus(actor, patientId, idempotencyKey));
  }

  @PostMapping(
      value = "/api/v1/device-bindings/confirmations/{idempotencyKey}/cancel",
      consumes = "application/json")
  ResponseEntity<ConfirmationStatusView> cancelConfirmation(
      Authentication principal,
      @PathVariable("idempotencyKey") String idempotencyKey,
      @RequestBody Map<String, Object> body) {
    if (!body.keySet().equals(CANCEL_CONFIRMATION_KEYS)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    UUID patientId = requiredUuid(body, "patientId");
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.cancelConfirmation(actor, patientId, idempotencyKey));
  }

  @PostMapping("/api/v1/device-bindings/{deviceId}/unbind")
  ResponseEntity<UnboundDeviceView> unbind(
      Authentication principal, @PathVariable("deviceId") String deviceId) {
    AuthenticatedActor actor = (AuthenticatedActor) principal.getPrincipal();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.unbindDevice(actor, deviceId));
  }

  @PostMapping("/api/v1/device/ws-ticket")
  ResponseEntity<WsTicketView> wsTicket(
      @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.issueWsTicket(extractBearer(authorization)));
  }

  @PostMapping("/api/v1/device/token/refresh")
  ResponseEntity<ClaimedDeviceTokenView> refreshToken(
      @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(pairingService.refreshDeviceToken(extractBearer(authorization)));
  }

  @ExceptionHandler(DevicePairingException.class)
  ResponseEntity<ErrorResponse> pairingFailure(DevicePairingException failure) {
    return error(failure.code().httpStatus(), failure.code().name(), failure.conflictType());
  }

  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class,
    MissingServletRequestParameterException.class,
    IllegalArgumentException.class
  })
  ResponseEntity<ErrorResponse> invalidInput(Exception ignored) {
    return error(400, Code.INVALID_INPUT.name(), null);
  }

  @ExceptionHandler({DataAccessException.class, TransactionException.class, IllegalStateException.class})
  ResponseEntity<ErrorResponse> unavailable(Exception error) {
    UUID traceId = UUID.randomUUID();
    LOG.error("Device pairing subsystem unavailable: traceId={}", traceId);
    return ResponseEntity.status(503)
        .cacheControl(CacheControl.noStore())
        .body(new ErrorResponse("DEVICE_PAIRING_UNAVAILABLE", traceId, null));
  }

  private ResponseEntity<ErrorResponse> error(
      int status, String code, ConflictType conflictType) {
    UUID traceId = UUID.randomUUID();
    LOG.warn("Device pairing request rejected: status={} code={} traceId={}", status, code, traceId);
    return ResponseEntity.status(status)
        .cacheControl(CacheControl.noStore())
        .body(new ErrorResponse(code, traceId, conflictType));
  }

  private static String extractBearer(String header) {
    if (header == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    String token = header.substring(7).trim();
    if (token.isEmpty()) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    return token;
  }

  private static String optionalString(Map<String, Object> body, String key) {
    if (!body.containsKey(key) || body.get(key) == null) return null;
    if (!(body.get(key) instanceof String s)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    return s;
  }

  private static String requiredString(Map<String, Object> body, String key) {
    if (!(body.get(key) instanceof String s) || s.isBlank()) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    return s;
  }

  private static UUID requiredUuid(Map<String, Object> body, String key) {
    try {
      return UUID.fromString(requiredString(body, key));
    } catch (IllegalArgumentException badUuid) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
  }

  private static Integer optionalInteger(Map<String, Object> body, String key) {
    if (!body.containsKey(key) || body.get(key) == null) return null;
    if (!(body.get(key) instanceof Number n)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    return n.intValue();
  }

  private static boolean optionalBoolean(Map<String, Object> body, String key) {
    if (!body.containsKey(key) || body.get(key) == null) return false;
    if (!(body.get(key) instanceof Boolean b)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    return b;
  }

  record ErrorResponse(String code, UUID traceId, ConflictType conflictType) {}
}
