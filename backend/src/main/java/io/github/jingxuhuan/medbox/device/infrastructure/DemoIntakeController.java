package io.github.jingxuhuan.medbox.device.infrastructure;

import io.github.jingxuhuan.medbox.device.application.DemoCredentials;
import io.github.jingxuhuan.medbox.device.application.DemoIntakeService;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("demo")
@RequestMapping("/api/v1/demo")
class DemoIntakeController {
  record PublishRequest(int slot, boolean reviewed) {}

  private final DemoCredentials credentials;
  private final DemoIntakeService service;

  DemoIntakeController(DemoCredentials credentials, DemoIntakeService service) {
    this.credentials = credentials;
    this.service = service;
  }

  @PostMapping("/plans")
  ResponseEntity<?> publish(
      @RequestHeader(value = "Authorization", required = false) String token,
      @RequestBody PublishRequest request) {
    if (!credentials.operator(token)) return unauthorized();
    if (!request.reviewed() || request.slot() < 1 || request.slot() > 6)
      return ResponseEntity.badRequest().body(Map.of("code", "INVALID_OR_UNREVIEWED_DEMO_PLAN"));
    return ResponseEntity.accepted().body(service.publish(request.slot()));
  }

  @GetMapping("/records")
  ResponseEntity<?> records(
      @RequestHeader(value = "Authorization", required = false) String token) {
    if (!credentials.operator(token)) return unauthorized();
    return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.records());
  }

  private ResponseEntity<?> unauthorized() {
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .body(Map.of("code", "DEMO_TOKEN_REQUIRED"));
  }
}
