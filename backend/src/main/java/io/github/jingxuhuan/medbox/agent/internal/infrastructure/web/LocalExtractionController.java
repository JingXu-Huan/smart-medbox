package io.github.jingxuhuan.medbox.agent.internal.infrastructure.web;

import io.github.jingxuhuan.medbox.agent.external.ExtractionException;
import io.github.jingxuhuan.medbox.agent.external.ExtractionException.Code;
import io.github.jingxuhuan.medbox.agent.external.ExtractionRequest;
import io.github.jingxuhuan.medbox.agent.external.ExtractionResult;
import io.github.jingxuhuan.medbox.agent.external.MedicationPlanExtraction;
import java.util.UUID;
import java.util.Map;
import java.util.Set;
import java.time.LocalDate;
import java.time.DateTimeException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Development entry only. No persisted patient resource or authorization claim is accepted. */
@RestController
@Profile("local")
class LocalExtractionController {
  private static final Logger LOG = LoggerFactory.getLogger(LocalExtractionController.class);
  private final MedicationPlanExtraction extraction;

  LocalExtractionController(MedicationPlanExtraction extraction) {
    this.extraction = extraction;
  }

  @PostMapping(value = "/api/v1/agent/medication-plans/extract", consumes = "application/json")
  ExtractionResult extract(@RequestBody Map<String, Object> body) {
    if (!Set.of("sourceText", "timezone", "referenceDate").containsAll(body.keySet())) {
      throw new ExtractionException(Code.INVALID_INPUT);
    }
    String reference = text(body.get("referenceDate"));
    LocalDate date = null;
    if (reference != null) {
      try {
        if (!reference.matches("\\d{4}-\\d{2}-\\d{2}")) {
          throw new ExtractionException(Code.INVALID_INPUT);
        }
        date = LocalDate.parse(reference);
      } catch (DateTimeException invalid) {
        throw new ExtractionException(Code.INVALID_INPUT);
      }
    }
    return extraction.extract(new ExtractionRequest(text(body.get("sourceText")),
        text(body.get("timezone")), date));
  }

  private String text(Object value) {
    if (value == null) return null;
    if (!(value instanceof String text)) throw new ExtractionException(Code.INVALID_INPUT);
    return text;
  }

  @ExceptionHandler(ExtractionException.class)
  ResponseEntity<ErrorResponse> failure(ExtractionException failure) {
    HttpStatus status = switch (failure.code()) {
      case INVALID_INPUT -> HttpStatus.BAD_REQUEST;
      case AGENT_DISABLED, MODEL_NOT_CONFIGURED, PROVIDER_UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
      case MODEL_TIMEOUT -> HttpStatus.GATEWAY_TIMEOUT;
      case MODEL_REFUSED, LOOP_LIMIT_REACHED -> HttpStatus.UNPROCESSABLE_ENTITY;
      case PROVIDER_REJECTED, INVALID_MODEL_RESPONSE -> HttpStatus.BAD_GATEWAY;
    };
    return error(status, failure.code());
  }

  @ExceptionHandler({HttpMessageNotReadableException.class, IllegalArgumentException.class})
  ResponseEntity<ErrorResponse> invalidInput(Exception ignored) {
    return error(HttpStatus.BAD_REQUEST, Code.INVALID_INPUT);
  }

  private ResponseEntity<ErrorResponse> error(HttpStatus status, Code code) {
    UUID traceId = UUID.randomUUID();
    LOG.warn("Medication extraction failed: code={} traceId={}", code, traceId);
    return ResponseEntity.status(status).body(new ErrorResponse(code.name(),
        "Extraction did not complete; review input or backend provider configuration", traceId));
  }

  record ErrorResponse(String code, String message, UUID traceId) {}
}
