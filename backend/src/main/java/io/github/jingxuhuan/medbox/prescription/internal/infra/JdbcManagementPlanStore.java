package io.github.jingxuhuan.medbox.prescription.internal.infra;

import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway.Command;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans.*;
import io.github.jingxuhuan.medbox.prescription.internal.application.ManagementPlanStore;
import io.github.jingxuhuan.medbox.prescription.internal.application.PlanFingerprint;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@Profile("!local")
class JdbcManagementPlanStore implements ManagementPlanStore, PlanFingerprint {
  private final JdbcTemplate jdbc;
  private final ObjectMapper json;
  JdbcManagementPlanStore(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }

  @Override public Optional<Schedule> schedule(UUID patientId) {
    return jdbc.query("SELECT * FROM management_schedule WHERE patient_id = ?", this::scheduleRow, patientId).stream().findFirst();
  }
  @Override public Schedule lockSchedule(UUID patientId, String timezone) {
    if (timezone != null) jdbc.update("""
        INSERT INTO management_schedule(patient_id, id, timezone) VALUES (?, ?, ?)
        ON CONFLICT (patient_id) DO NOTHING
        """, patientId, UUID.randomUUID(), timezone);
    return jdbc.query("SELECT * FROM management_schedule WHERE patient_id = ? FOR UPDATE",
        this::scheduleRow, patientId).getFirst();
  }
  private Schedule scheduleRow(ResultSet rs, int row) throws SQLException {
    return new Schedule(rs.getObject("id", UUID.class), rs.getObject("patient_id", UUID.class),
        rs.getString("timezone"), rs.getLong("revision"), (Long) rs.getObject("published_revision"));
  }
  @Override public List<Plan> plans(UUID patientId) {
    return jdbc.query("""
        SELECT content FROM (
          SELECT DISTINCT ON (plan_id) plan_id, content, created_at
          FROM management_plan_revision WHERE patient_id = ? ORDER BY plan_id, revision DESC
        ) current_plans ORDER BY created_at DESC, plan_id
        """, (rs, row) -> json.readValue(rs.getString(1), Plan.class), patientId);
  }
  @Override public void append(UUID patientId, UUID actorId, Plan plan, Instant now) {
    jdbc.update("""
        INSERT INTO management_plan_revision(plan_id, revision, patient_id, actor_id, source, content, created_at)
        VALUES (?, ?, ?, ?, 'MANAGEMENT_REVIEWED', ?::jsonb, ?)
        """, plan.id(), plan.revision(), patientId, actorId, json.writeValueAsString(plan), Timestamp.from(now));
  }
  @Override public void advance(UUID patientId, long revision, boolean published) {
    jdbc.update("""
        UPDATE management_schedule SET revision = ?,
          published_revision = CASE WHEN ? THEN ? ELSE published_revision END WHERE patient_id = ?
        """, revision, published, revision, patientId);
  }
  @Override public Optional<SavedRequest> request(UUID actorId, String key) {
    return jdbc.query("SELECT * FROM management_plan_request WHERE actor_id = ? AND request_key = ?",
        (rs, row) -> new SavedRequest(rs.getObject("patient_id", UUID.class), rs.getString("fingerprint"),
            json.readValue(rs.getString("result"), Mutation.class)), actorId, key).stream().findFirst();
  }
  @Override public void saveRequest(UUID actorId, UUID patientId, String key, String fingerprint, Mutation result, Instant now) {
    jdbc.update("""
        INSERT INTO management_plan_request(actor_id, request_key, patient_id, fingerprint, result, created_at)
        VALUES (?, ?, ?, ?, ?::jsonb, ?)
        """, actorId, key, patientId, fingerprint, json.writeValueAsString(result), Timestamp.from(now));
  }
  @Override public String hash(Object request) {
    try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
        .digest(json.writeValueAsString(request).getBytes(StandardCharsets.UTF_8))); }
    catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
  }
  @Override public long latestVersion(String deviceId, long epoch) {
    return jdbc.queryForObject("SELECT coalesce(max(version), 0) FROM plan_version WHERE device_id = ? AND binding_epoch = ?",
        Long.class, deviceId, epoch);
  }
  @Override public void savePublication(UUID versionId, UUID patientId, UUID actorId, String deviceId,
      Command command, List<ScheduledTask> tasks, Instant now) {
    jdbc.update("""
        INSERT INTO plan_version(id, device_id, patient_id, binding_epoch, version, status, timezone,
          snapshot, effective_at, valid_until, created_at, schedule_id, actor_id, source)
        VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?, ?::jsonb, ?, ?, ?, ?, ?, 'MANAGEMENT_REVIEWED')
        """, versionId, deviceId, patientId, command.bindingEpoch(), command.planVersion(), command.timezone(),
        json.writeValueAsString(command), Timestamp.from(command.effectiveAt()), Timestamp.from(command.validUntil()),
        Timestamp.from(now), command.planId(), actorId);
    jdbc.batchUpdate("""
        INSERT INTO plan_task(version_id, task_id, patient_id, plan_id, medication_id, slot, medicine_name,
          quantity, unit, scheduled_at, window_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?::numeric, ?, ?, ?)
        """, tasks, 250, (ps, task) -> {
      ps.setObject(1, versionId); ps.setObject(2, task.taskId()); ps.setObject(3, patientId);
      ps.setObject(4, task.planId()); ps.setObject(5, task.medicationId()); ps.setInt(6, task.slot());
      ps.setString(7, task.medicineName()); ps.setString(8, task.quantity()); ps.setString(9, task.unit());
      ps.setTimestamp(10, Timestamp.from(task.scheduledAt())); ps.setTimestamp(11, Timestamp.from(task.windowEnd()));
    });
  }
  @Override public List<ScheduledTask> tasks(UUID patientId, Instant from, Instant until) {
    return jdbc.query("""
        WITH versions AS (
          SELECT id, patient_id, version, effective_at,
            lead(effective_at) OVER (PARTITION BY device_id, binding_epoch ORDER BY version) AS next_effective
          FROM plan_version WHERE patient_id = ? AND status = 'PUBLISHED'
        )
        SELECT DISTINCT ON (t.task_id) t.* FROM plan_task t JOIN versions v ON v.id = t.version_id
        WHERE t.patient_id = ? AND t.scheduled_at >= ? AND t.scheduled_at < ?
          AND t.scheduled_at >= v.effective_at
          AND (v.next_effective IS NULL OR t.scheduled_at < v.next_effective)
        ORDER BY t.task_id, v.version DESC
        """, (rs, row) -> new ScheduledTask(rs.getObject("task_id", UUID.class), rs.getObject("plan_id", UUID.class),
        rs.getObject("medication_id", UUID.class), rs.getInt("slot"), rs.getString("medicine_name"),
        rs.getBigDecimal("quantity").stripTrailingZeros().toPlainString(), rs.getString("unit"),
        rs.getTimestamp("scheduled_at").toInstant(), rs.getTimestamp("window_end").toInstant()),
        patientId, patientId, Timestamp.from(from), Timestamp.from(until));
  }
}
