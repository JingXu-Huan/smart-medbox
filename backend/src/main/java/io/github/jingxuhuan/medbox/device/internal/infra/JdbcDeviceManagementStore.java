package io.github.jingxuhuan.medbox.device.internal.infra;

import io.github.jingxuhuan.medbox.device.external.DeviceManagement.Reminders;
import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway.*;
import io.github.jingxuhuan.medbox.device.internal.application.DeviceManagementStore;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@Profile("!local")
class JdbcDeviceManagementStore implements DeviceManagementStore {
  private final JdbcTemplate jdbc;
  private final ObjectMapper json;
  JdbcDeviceManagementStore(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }

  @Override public Optional<Reminders> reminders(UUID patientId) {
    return jdbc.query("SELECT * FROM device_reminder_preference WHERE patient_id = ?", (rs, row) ->
        new Reminders(rs.getLong("revision"), rs.getBoolean("light_reminder"), rs.getBoolean("sound_reminder"),
            "SAVED_NOT_APPLIED"), patientId).stream().findFirst();
  }
  @Override public boolean saveReminders(UUID patientId, UUID actorId, long expected, boolean light, boolean sound, Instant now) {
    if (expected == 0) {
      return jdbc.update("""
          INSERT INTO device_reminder_preference(patient_id, revision, light_reminder, sound_reminder, actor_id, source, updated_at)
          VALUES (?, 1, ?, ?, ?, 'MANAGEMENT', ?) ON CONFLICT (patient_id) DO NOTHING
          """, patientId, light, sound, actorId, Timestamp.from(now)) == 1;
    }
    return jdbc.update("""
        UPDATE device_reminder_preference SET revision = revision + 1, light_reminder = ?,
          sound_reminder = ?, actor_id = ?, source = 'MANAGEMENT', updated_at = ?
        WHERE patient_id = ? AND revision = ?
        """, light, sound, actorId, Timestamp.from(now), patientId, expected) == 1;
  }
  @Override public void enqueue(Binding binding, UUID commandId, Instant now, Instant expiresAt, Command command) {
    var envelope = new LinkedHashMap<String, Object>();
    envelope.put("schemaVersion", "1.0"); envelope.put("type", "PLAN_COMMAND");
    envelope.put("messageId", commandId); envelope.put("deviceId", binding.deviceId());
    envelope.put("occurredAt", now); envelope.put("connectionId", null);
    envelope.put("expiresAt", expiresAt); envelope.put("data", command);
    jdbc.update("""
        INSERT INTO message_outbox(id, device_id, message_type, payload, expires_at, next_attempt_at)
        VALUES (?, ?, 'PLAN_COMMAND', ?::jsonb, ?, ?)
        """, commandId, binding.deviceId(), json.writeValueAsString(envelope), Timestamp.from(expiresAt), Timestamp.from(now));
  }
}
