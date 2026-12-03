package io.github.jingxuhuan.medbox.device.application;

import static io.github.jingxuhuan.medbox.device.application.DemoCredentials.DEVICE;
import static io.github.jingxuhuan.medbox.device.domain.MqttTopics.Kind.*;

import io.github.jingxuhuan.medbox.device.domain.MqttTopics;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
@Profile("demo")
public class DemoIntakeService {
  private static final UUID SUBJECT = UUID.fromString("19df2f37-be91-4612-82b5-41030a068d2f");
  private final JdbcTemplate db;
  private final ObjectMapper json;

  public DemoIntakeService(JdbcTemplate db, ObjectMapper json) {
    this.db = db;
    this.json = json;
  }

  @Transactional
  public Map<String, Object> publish(int slot) {
    if (slot < 1 || slot > 6) throw new IllegalArgumentException("INVALID_SLOT");
    db.update(
        "INSERT INTO app_user(id, display_name) VALUES (?, '演示用药人') ON CONFLICT DO NOTHING",
        SUBJECT);
    db.update(
        "INSERT INTO device(id, patient_id) VALUES (?, ?) ON CONFLICT DO NOTHING", DEVICE, SUBJECT);
    db.queryForObject(
        "SELECT id FROM device WHERE id=? AND patient_id=? AND binding_epoch=1 FOR UPDATE",
        String.class,
        DEVICE,
        SUBJECT);
    long version =
        db.queryForObject(
            "SELECT coalesce(max(version), 0) + 1 FROM plan_version WHERE device_id=? AND"
                + " binding_epoch=1",
            Long.class,
            DEVICE);
    Instant now = Instant.now();
    Instant scheduled = now.plusSeconds(15);
    Instant end = scheduled.plusSeconds(120);
    UUID plan = UUID.randomUUID(), command = UUID.randomUUID(), task = UUID.randomUUID();
    Map<String, Object> taskData =
        Map.of(
            "taskId",
            task.toString(),
            "slot",
            slot,
            "scheduledAt",
            scheduled.toString(),
            "windowEnd",
            end.toString(),
            "quantity",
            "1",
            "unit",
            "片");
    Map<String, Object> data =
        Map.of(
            "bindingEpoch",
            1,
            "planId",
            plan.toString(),
            "planVersion",
            version,
            "action",
            "REPLACE",
            "effectiveAt",
            now.toString(),
            "validUntil",
            end.toString(),
            "timezone",
            "Asia/Shanghai",
            "tasks",
            List.of(taskData));
    Map<String, Object> envelope =
        new LinkedHashMap<>(
            Map.of(
                "schemaVersion",
                "1.0",
                "type",
                "PLAN_COMMAND",
                "messageId",
                command.toString(),
                "deviceId",
                DEVICE,
                "occurredAt",
                now.toString(),
                "expiresAt",
                scheduled.toString(),
                "data",
                data));
    envelope.put("connectionId", null);
    // Replace any still-pending delivery without rewriting previous plan versions.
    db.update(
        "UPDATE message_outbox SET next_attempt_at=expires_at WHERE device_id=? AND demo_applied_at"
            + " IS NULL",
        DEVICE);
    db.update(
        """
        INSERT INTO plan_version(id, device_id, patient_id, binding_epoch, version, status,
            timezone, snapshot, effective_at, valid_until)
        VALUES (?, ?, ?, 1, ?, 'PUBLISHED', 'Asia/Shanghai', cast(? as jsonb), ?, ?)
        """,
        plan,
        DEVICE,
        SUBJECT,
        version,
        json.writeValueAsString(data),
        Timestamp.from(now),
        Timestamp.from(end));
    db.update(
        """
        INSERT INTO message_outbox(id, device_id, topic, payload, expires_at)
        VALUES (?, ?, ?, cast(? as jsonb), ?)
        """,
        command,
        DEVICE,
        MqttTopics.forDevice(DEVICE, PLAN),
        json.writeValueAsString(envelope),
        Timestamp.from(scheduled));
    return Map.of(
        "planId", plan, "taskId", task, "scheduledAt", scheduled.toString(), "status", "QUEUED");
  }

  public List<Map<String, Object>> dispatchable() {
    return db.queryForList(
        """
        SELECT id, topic, payload::text AS payload, expires_at FROM message_outbox
        WHERE device_id=? AND demo_applied_at IS NULL AND next_attempt_at<=now() AND expires_at>now()
        ORDER BY next_attempt_at LIMIT 1
        """,
        DEVICE);
  }

  public void attempted(UUID id) {
    db.update(
        "UPDATE message_outbox SET attempts=attempts+1, next_attempt_at=now()+interval '2 seconds'"
            + " WHERE id=?",
        id);
  }

  public void brokerAccepted(UUID id) {
    db.update(
        "UPDATE message_outbox SET published_at=coalesce(published_at, now()) WHERE id=?", id);
  }

  @Transactional
  public void receive(String topic, String body) {
    if (body.length() > 8192) return;
    try {
      accept(topic, json.readTree(body), body);
    } catch (IllegalArgumentException
        | java.time.DateTimeException
        | tools.jackson.core.JacksonException invalid) {
      // Reject malformed input, without persisting its payload or exposing it in logs.
    }
  }

  private void accept(String topic, JsonNode message, String body) {
    boolean ack = MqttTopics.forDevice(DEVICE, ACK).equals(topic);
    boolean intake = MqttTopics.forDevice(DEVICE, INTAKE).equals(topic);
    if ((!ack && !intake)
        || !"1.0".equals(str(message, "schemaVersion"))
        || !DEVICE.equals(str(message, "deviceId"))
        || !(ack ? "PLAN_ACK" : "INTAKE_CONFIRMED").equals(str(message, "type"))) return;
    UUID messageId = UUID.fromString(str(message, "messageId"));
    UUID.fromString(str(message, "connectionId"));
    Instant occurred = Instant.parse(str(message, "occurredAt"));
    if (occurred.isAfter(Instant.now().plusSeconds(5))) return;
    JsonNode data = message.path("data");
    UUID plan = UUID.fromString(str(data, "planId"));
    long version = integer(data, "planVersion");
    if (integer(data, "bindingEpoch") != 1 || version <= 0) return;
    List<String> snapshots =
        db.queryForList(
            """
            SELECT p.snapshot::text FROM plan_version p JOIN device d ON d.id=p.device_id
            WHERE p.id=? AND p.device_id=? AND p.patient_id=? AND p.binding_epoch=1 AND p.version=?
              AND p.status='PUBLISHED' AND d.binding_epoch=p.binding_epoch AND d.patient_id=p.patient_id
            """,
            String.class,
            plan,
            DEVICE,
            SUBJECT,
            version);
    if (snapshots.isEmpty()) return;
    JsonNode task = json.readTree(snapshots.getFirst()).path("tasks").path(0);
    UUID command = null;
    if (ack) {
      if (!"APPLIED".equals(str(data, "result"))) return;
      command = UUID.fromString(str(data, "commandId"));
      if (Boolean.FALSE.equals(
          db.queryForObject(
              """
              SELECT EXISTS(SELECT 1 FROM message_outbox WHERE id=? AND device_id=?
              AND payload->'data'->>'planId'=? AND expires_at>?)
              """,
              Boolean.class,
              command,
              DEVICE,
              plan.toString(),
              Timestamp.from(occurred)))) return;
    } else {
      if (integer(message, "eventSeq") < 1
          || !"DEVICE_SELF".equals(str(data, "source"))
          || !str(task, "taskId").equals(str(data, "taskId"))
          || integer(task, "slot") != integer(data, "slot")
          || !str(task, "quantity").equals(str(data, "quantity"))
          || !str(task, "unit").equals(str(data, "unit"))
          || occurred.isBefore(Instant.parse(str(task, "scheduledAt")))
          || occurred.isAfter(Instant.parse(str(task, "windowEnd")))
          || Boolean.FALSE.equals(
              db.queryForObject(
                  """
                  SELECT EXISTS(SELECT 1 FROM message_outbox WHERE device_id=?
                  AND payload->'data'->>'planId'=? AND demo_applied_at IS NOT NULL)
                  """,
                  Boolean.class,
                  DEVICE,
                  plan.toString()))) return;
    }
    int inserted =
        db.update(
            """
            INSERT INTO message_inbox(device_id,message_id,type,payload,occurred_at,processed_at)
            VALUES (?,?,?,cast(? as jsonb),?,now()) ON CONFLICT (device_id,message_id) DO NOTHING
            """,
            DEVICE,
            messageId,
            str(message, "type"),
            body,
            Timestamp.from(occurred));
    if (inserted == 0) return;
    if (ack) {
      db.update(
          "UPDATE message_outbox SET demo_applied_at=now() WHERE id=? AND demo_applied_at IS NULL",
          command);
    } else {
      db.update(
          """
          INSERT INTO demo_intake(plan_id,task_id,event_id,occurred_at)
          VALUES (?,?,?,?) ON CONFLICT DO NOTHING
          """,
          plan,
          UUID.fromString(str(task, "taskId")),
          messageId,
          Timestamp.from(occurred));
    }
  }

  public List<Map<String, Object>> records() {
    return db.queryForList(
        """
        SELECT p.id AS "planId", p.version AS "planVersion",
          p.snapshot->'tasks'->0->>'taskId' AS "taskId",
          (p.snapshot->'tasks'->0->>'slot')::int AS slot,
          p.snapshot->'tasks'->0->>'scheduledAt' AS "scheduledAt",
          CASE WHEN i.plan_id IS NOT NULL THEN 'INTAKE_CONFIRMED'
               WHEN o.demo_applied_at IS NOT NULL THEN 'APPLIED'
               WHEN o.expires_at <= now() THEN 'EXPIRED' ELSE 'QUEUED' END AS status,
          i.occurred_at AS "confirmedAt", i.received_at AS "receivedAt"
        FROM plan_version p JOIN message_outbox o ON o.device_id=p.device_id
          AND o.payload->'data'->>'planId'=p.id::text
        LEFT JOIN demo_intake i ON i.plan_id=p.id
        WHERE p.device_id=? AND p.patient_id=? AND p.binding_epoch=1
        ORDER BY p.version DESC LIMIT 20
        """,
        DEVICE,
        SUBJECT);
  }

  private static String str(JsonNode node, String field) {
    JsonNode value = node.path(field);
    if (!value.isTextual()) throw new IllegalArgumentException(field);
    return value.asText();
  }

  private static long integer(JsonNode node, String field) {
    JsonNode value = node.path(field);
    if (!value.isIntegralNumber() || !value.canConvertToLong())
      throw new IllegalArgumentException(field);
    return value.asLong();
  }
}
