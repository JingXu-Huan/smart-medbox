package io.github.jingxuhuan.medbox.report.internal.infra.web;

import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.inventory.external.ManagementInventory;
import io.github.jingxuhuan.medbox.inventory.external.ManagementInventory.Inventory;
import io.github.jingxuhuan.medbox.report.external.ManagementReports;
import io.github.jingxuhuan.medbox.report.external.ManagementReports.*;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
@RequestMapping("/api/v1/patients/{patientId}")
class ManagementReportController {
  private final ManagementReports reports;
  private final ManagementInventory inventory;
  ManagementReportController(ManagementReports reports, ManagementInventory inventory) {
    this.reports = reports; this.inventory = inventory;
  }
  @GetMapping("/today")
  ResponseEntity<Today> today(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @RequestParam String timezone) { return response(reports.today(actor.actorId(), patientId, timezone)); }
  @GetMapping("/charts")
  ResponseEntity<Charts> charts(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId,
      @RequestParam String timezone, @RequestParam String range) {
    return response(reports.charts(actor.actorId(), patientId, timezone, range));
  }
  @GetMapping("/inventory")
  ResponseEntity<Inventory> inventory(@AuthenticationPrincipal AuthenticatedActor actor, @PathVariable UUID patientId) {
    return response(inventory.slots(actor.actorId(), patientId));
  }
  private static <T> ResponseEntity<T> response(T result) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result); }
}
