package io.github.jingxuhuan.medbox.device.internal.infra.web;

import io.github.jingxuhuan.medbox.device.external.DeviceManagement;
import io.github.jingxuhuan.medbox.device.external.DeviceManagement.*;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
@RequestMapping("/api/v1/patients/{patientId}/reminders")
class DeviceManagementController {
  private final DeviceManagement management;
  DeviceManagementController(DeviceManagement management) { this.management = management; }
  @GetMapping
  ResponseEntity<Reminders> get(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(management.reminders(actor.actorId(), patientId));
  }
  @PostMapping
  ResponseEntity<Reminders> save(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @RequestBody ReminderChange request) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(management.saveReminders(actor.actorId(), patientId, request));
  }
}
