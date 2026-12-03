package io.github.jingxuhuan.medbox.device.external;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** All calls must participate in the caller's transaction; no network IO is performed. */
public interface DevicePlanGateway {
  Binding lockBinding(UUID actorId, UUID patientId, String deviceId, Long expectedEpoch);
  void enqueue(Binding binding, UUID commandId, Instant now, Instant expiresAt, Command command);

  record Binding(String deviceId, UUID patientId, long bindingEpoch) {}
  record Task(UUID batchId, UUID taskId, int slot, String medicineKind, Instant scheduledAt,
      Instant windowEnd, String quantity, String unit, String instructions) {}
  record Command(long bindingEpoch, UUID planId, long planVersion, Long previousVersion,
      String action, String changeType, String changeSummary, String title, Instant effectiveAt,
      Instant validUntil, String timezone, List<Task> tasks) {
    public Command { tasks = List.copyOf(tasks); }
  }
}
