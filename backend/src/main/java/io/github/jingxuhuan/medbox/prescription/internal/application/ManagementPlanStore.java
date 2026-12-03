package io.github.jingxuhuan.medbox.prescription.internal.application;

import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway.Command;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ManagementPlanStore {
  record Schedule(UUID id, UUID patientId, String timezone, long revision, Long publishedRevision) {}
  record SavedRequest(UUID patientId, String fingerprint, Mutation result) {}
  Optional<Schedule> schedule(UUID patientId);
  Schedule lockSchedule(UUID patientId, String timezone);
  List<Plan> plans(UUID patientId);
  void append(UUID patientId, UUID actorId, Plan plan, Instant now);
  void advance(UUID patientId, long revision, boolean published);
  Optional<SavedRequest> request(UUID actorId, String key);
  void saveRequest(UUID actorId, UUID patientId, String key, String fingerprint, Mutation result, Instant now);
  long latestVersion(String deviceId, long epoch);
  void savePublication(UUID versionId, UUID patientId, UUID actorId, String deviceId,
      Command command, List<ScheduledTask> tasks, Instant now);
  List<ScheduledTask> tasks(UUID patientId, Instant from, Instant until);
}
