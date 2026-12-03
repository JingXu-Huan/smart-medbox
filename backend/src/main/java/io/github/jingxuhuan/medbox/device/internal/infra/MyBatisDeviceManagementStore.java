package io.github.jingxuhuan.medbox.device.internal.infra;

import io.github.jingxuhuan.medbox.device.external.DeviceManagement.Reminders;
import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway.*;
import io.github.jingxuhuan.medbox.device.internal.application.DeviceManagementStore;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceManagementMapper;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@Profile("!local")
class MyBatisDeviceManagementStore implements DeviceManagementStore {
  private final DeviceManagementMapper mapper;
  private final ObjectMapper json;
  MyBatisDeviceManagementStore(DeviceManagementMapper mapper, ObjectMapper json) { this.mapper = mapper; this.json = json; }
  @Override public Optional<Reminders> reminders(UUID patientId) {
    return Optional.ofNullable(mapper.reminders(patientId)).map(row -> new Reminders(row.revision, row.lightReminder, row.soundReminder, "SAVED_NOT_APPLIED"));
  }
  @Override public boolean saveReminders(UUID patientId, UUID actorId, long expected, boolean light, boolean sound, Instant now) {
    return (expected == 0 ? mapper.insertReminder(patientId, actorId, light, sound, now)
        : mapper.updateReminder(patientId, actorId, expected, light, sound, now)) == 1;
  }
  @Override public void enqueue(Binding binding, UUID commandId, Instant now, Instant expiresAt, Command command) {
    var envelope = new LinkedHashMap<String, Object>();
    envelope.put("schemaVersion", "1.0"); envelope.put("type", "PLAN_COMMAND");
    envelope.put("messageId", commandId); envelope.put("deviceId", binding.deviceId());
    envelope.put("occurredAt", now); envelope.put("connectionId", null);
    envelope.put("expiresAt", expiresAt); envelope.put("data", command);
    mapper.enqueue(commandId, binding.deviceId(), json.writeValueAsString(envelope), expiresAt, now);
  }
}
