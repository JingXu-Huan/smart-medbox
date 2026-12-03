package io.github.jingxuhuan.medbox.prescription.external;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Management plans are reviewed definitions; QUEUED never means device APPLIED. */
public interface ManagementPlans {
  PlanList list(UUID actorId, UUID patientId);
  Mutation create(UUID actorId, UUID patientId, String key, CreatePlan request);
  Mutation setEnabled(UUID actorId, UUID patientId, UUID planId, String key, SetEnabled request);
  Mutation publish(UUID actorId, UUID patientId, String key, Publish request);
  List<ScheduledTask> tasks(UUID actorId, UUID patientId, Instant from, Instant until);

  record Dose(String quantity, String unit) {}
  record Medication(String id, String name, String strength, Dose dose, String route,
      String frequencyText, Integer timesPerDay, List<String> times, LocalDate startDate,
      LocalDate endDate, Integer slot, String instructions, String medicineKind) {
    public Medication { if (times != null) times = List.copyOf(times); }
  }
  record Plan(UUID id, long revision, String planName, String reminderMode,
      List<Medication> medications, boolean enabled) {
    public Plan { medications = List.copyOf(medications); }
  }
  record Target(String deviceId, Long bindingEpoch) {}
  record CreatePlan(String planName, String reminderMode, List<Medication> medications,
      String timezone, Boolean reviewed, Target target) {
    public CreatePlan { if (medications != null) medications = List.copyOf(medications); }
  }
  record SetEnabled(Long expectedRevision, Boolean enabled, Target target) {}
  record Publish(Long expectedScheduleRevision, Target target) {}
  record PlanList(UUID scheduleId, long scheduleRevision, String timezone,
      List<Plan> plans, String deliveryStatus) {
    public PlanList { plans = List.copyOf(plans); }
  }
  record Publication(UUID commandId, String deviceId, long bindingEpoch, long planVersion,
      String status, Instant expiresAt) {}
  record Mutation(PlanList state, UUID changedPlanId, Publication publication) {}
  record ScheduledTask(UUID taskId, UUID planId, UUID medicationId, int slot, String medicineName,
      String quantity, String unit, Instant scheduledAt, Instant windowEnd) {}
}
