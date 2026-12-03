package io.github.jingxuhuan.medbox.prescription.internal.infra;

import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway.Command;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans.*;
import io.github.jingxuhuan.medbox.prescription.internal.application.ManagementPlanStore;
import io.github.jingxuhuan.medbox.prescription.internal.application.PlanFingerprint;
import io.github.jingxuhuan.medbox.prescription.internal.infra.persistence.ManagementPlanMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@Profile("!local")
class MyBatisManagementPlanStore implements ManagementPlanStore, PlanFingerprint {
  private final ManagementPlanMapper mapper;
  private final ObjectMapper json;
  MyBatisManagementPlanStore(ManagementPlanMapper mapper, ObjectMapper json) { this.mapper = mapper; this.json = json; }
  private Schedule schedule(ManagementPlanMapper.ScheduleRow row) {
    return new Schedule(row.id, row.patientId, row.timezone, row.revision, row.publishedRevision);
  }
  @Override public Optional<Schedule> schedule(UUID patientId) { return Optional.ofNullable(mapper.schedule(patientId)).map(this::schedule); }
  @Override public Schedule lockSchedule(UUID patientId, String timezone) {
    if (timezone != null) mapper.insertSchedule(patientId, UUID.randomUUID(), timezone);
    return schedule(mapper.lockSchedule(patientId));
  }
  @Override public List<Plan> plans(UUID patientId) {
    return mapper.plans(patientId).stream().map(value -> json.readValue(value, Plan.class)).toList();
  }
  @Override public void append(UUID patientId, UUID actorId, Plan plan, Instant now) {
    mapper.append(plan.id(), plan.revision(), patientId, actorId, json.writeValueAsString(plan), now);
  }
  @Override public void advance(UUID patientId, long revision, boolean published) { mapper.advance(patientId, revision, published); }
  @Override public Optional<SavedRequest> request(UUID actorId, String key) {
    return Optional.ofNullable(mapper.request(actorId, key)).map(row -> new SavedRequest(row.patientId, row.fingerprint, json.readValue(row.result, Mutation.class)));
  }
  @Override public void saveRequest(UUID actorId, UUID patientId, String key, String fingerprint, Mutation result, Instant now) {
    mapper.saveRequest(actorId, patientId, key, fingerprint, json.writeValueAsString(result), now);
  }
  @Override public String hash(Object request) {
    try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsString(request).getBytes(StandardCharsets.UTF_8))); }
    catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
  }
  @Override public long latestVersion(String deviceId, long epoch) { return mapper.latestVersion(deviceId, epoch); }
  @Override public void savePublication(UUID versionId, UUID patientId, UUID actorId, String deviceId, Command command, List<ScheduledTask> tasks, Instant now) {
    mapper.savePublication(versionId, patientId, actorId, deviceId, command.bindingEpoch(), command.planVersion(), command.timezone(),
        json.writeValueAsString(command), command.effectiveAt(), command.validUntil(), now, command.planId());
    for (int i = 0; i < tasks.size(); i += 250) {
      mapper.saveTasks(versionId, patientId, tasks.subList(i, Math.min(i + 250, tasks.size())));
    }
  }
  @Override public List<ScheduledTask> tasks(UUID patientId, Instant from, Instant until) {
    return mapper.tasks(patientId, from, until).stream().map(row -> new ScheduledTask(row.taskId, row.planId, row.medicationId,
        row.slot, row.medicineName, row.quantity.stripTrailingZeros().toPlainString(), row.unit, row.scheduledAt, row.windowEnd)).toList();
  }
}
