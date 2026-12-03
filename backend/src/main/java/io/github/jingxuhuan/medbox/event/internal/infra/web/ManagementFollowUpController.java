package io.github.jingxuhuan.medbox.event.internal.infra.web;

import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps;
import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps.*;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
@RequestMapping("/api/v1/patients/{patientId}/attention")
class ManagementFollowUpController {
  private final ManagementFollowUps followUps;
  ManagementFollowUpController(ManagementFollowUps followUps) { this.followUps = followUps; }
  @GetMapping
  ResponseEntity<Issues> list(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(followUps.list(actor.actorId(), patientId));
  }
  @PostMapping("/{issueId}/actions")
  ResponseEntity<Issue> act(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @PathVariable UUID issueId, @RequestHeader("Idempotency-Key") String key, @RequestBody ActionChange request) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(followUps.act(actor.actorId(), patientId, issueId, key, request));
  }
}
