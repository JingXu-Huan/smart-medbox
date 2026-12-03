package io.github.jingxuhuan.medbox.prescription.internal.infra.web;

import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans.*;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
@RequestMapping("/api/v1/patients/{patientId}")
class ManagementPlanController {
  private final ManagementPlans plans;
  ManagementPlanController(ManagementPlans plans) { this.plans = plans; }
  @GetMapping("/plans")
  ResponseEntity<PlanList> list(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId) {
    return response(plans.list(actor.actorId(), patientId));
  }
  @PostMapping("/plans")
  ResponseEntity<Mutation> create(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @RequestHeader("Idempotency-Key") String key, @RequestBody CreatePlan request) {
    return response(plans.create(actor.actorId(), patientId, key, request));
  }
  @PostMapping("/plans/{planId}/enabled")
  ResponseEntity<Mutation> enabled(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @PathVariable UUID planId, @RequestHeader("Idempotency-Key") String key, @RequestBody SetEnabled request) {
    return response(plans.setEnabled(actor.actorId(), patientId, planId, key, request));
  }
  @PostMapping("/schedule/publish")
  ResponseEntity<Mutation> publish(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @RequestHeader("Idempotency-Key") String key, @RequestBody Publish request) {
    return response(plans.publish(actor.actorId(), patientId, key, request));
  }
  private static <T> ResponseEntity<T> response(T result) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
  }
}
