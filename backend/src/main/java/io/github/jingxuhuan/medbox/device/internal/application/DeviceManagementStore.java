package io.github.jingxuhuan.medbox.device.internal.application;

import io.github.jingxuhuan.medbox.device.external.DeviceManagement.Reminders;
import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway.*;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface DeviceManagementStore {
  Optional<Reminders> reminders(UUID patientId);
  boolean saveReminders(UUID patientId, UUID actorId, long expectedRevision, boolean light, boolean sound, Instant now);
  void enqueue(Binding binding, UUID commandId, Instant now, Instant expiresAt, Command command);
}
