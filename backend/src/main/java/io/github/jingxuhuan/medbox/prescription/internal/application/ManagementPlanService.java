package io.github.jingxuhuan.medbox.prescription.internal.application;

import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans;
import io.github.jingxuhuan.medbox.prescription.external.PlanRejected;
import io.github.jingxuhuan.medbox.prescription.internal.application.ManagementPlanStore.Schedule;
import io.github.jingxuhuan.medbox.prescription.internal.domain.ManagementSchedulePolicy;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@Profile("!local")
class ManagementPlanService implements ManagementPlans {
  private static final Logger LOG = LoggerFactory.getLogger(ManagementPlanService.class);
  private final ManagementPlanStore store;
  private final ObjectAuthorization authorization;
  private final DevicePlanGateway devices;
  private final PlanFingerprint fingerprints;
  private final Clock clock;

  ManagementPlanService(ManagementPlanStore store, ObjectAuthorization authorization,
      DevicePlanGateway devices, PlanFingerprint fingerprints, Clock clock) {
    this.store = store;
    this.authorization = authorization;
    this.devices = devices;
    this.fingerprints = fingerprints;
    this.clock = clock;
  }

  @Override
  @Transactional(readOnly = true)
  public PlanList list(UUID actorId, UUID patientId) {
    authorization.requirePatientPermission(actorId, patientId, "plan.read");
    return store.schedule(patientId).map(this::view)
        .orElseGet(() -> new PlanList(null, 0, null, List.of(), "NOT_PUBLISHED"));
  }

  @Override
  @Transactional
  public Mutation create(UUID actorId, UUID patientId, String key, CreatePlan request) {
    if (request == null) throw new PlanRejected("INVALID_PLAN");
    if (request.timezone() == null) throw new PlanRejected("INVALID_TIMEZONE");
    return mutate(actorId, patientId, key, List.of("CREATE", request), request.timezone(), state -> {
      if (!Boolean.TRUE.equals(request.reviewed())) throw new PlanRejected("REVIEW_REQUIRED");
      if (!state.timezone().equals(request.timezone())) throw new PlanRejected("TIMEZONE_CONFLICT");
      if (store.plans(patientId).size() >= 20) throw new PlanRejected("PLAN_LIMIT_REACHED");
      requireTargetForPublished(state, request.target());
      Plan plan = normalize(request);
      store.append(patientId, actorId, plan, clock.instant());
      return finish(actorId, state, plan.id(), request.target());
    });
  }

  @Override
  @Transactional
  public Mutation setEnabled(UUID actorId, UUID patientId, UUID planId, String key, SetEnabled request) {
    if (request == null || request.expectedRevision() == null || request.enabled() == null) {
      throw new PlanRejected("INVALID_PLAN");
    }
    return mutate(actorId, patientId, key, List.of("ENABLED", planId, request), null, state -> {
      Plan old = store.plans(patientId).stream().filter(p -> p.id().equals(planId)).findFirst()
          .orElseThrow(() -> new PlanRejected("PLAN_NOT_FOUND"));
      if (old.revision() != request.expectedRevision()) throw new PlanRejected("REVISION_CONFLICT");
      requireTargetForPublished(state, request.target());
      if (old.enabled() == request.enabled()) return new Mutation(view(state), planId, null);
      Plan next = new Plan(old.id(), old.revision() + 1, old.planName(), old.reminderMode(),
          old.medications(), request.enabled());
      store.append(patientId, actorId, next, clock.instant());
      return finish(actorId, state, planId, request.target());
    });
  }

  @Override
  @Transactional
  public Mutation publish(UUID actorId, UUID patientId, String key, Publish request) {
    if (request == null || request.expectedScheduleRevision() == null || request.target() == null) {
      throw new PlanRejected("BINDING_REQUIRED");
    }
    return mutate(actorId, patientId, key, List.of("PUBLISH", request), null, state -> {
      if (state.revision() != request.expectedScheduleRevision()) throw new PlanRejected("REVISION_CONFLICT");
      Publication publication = queue(actorId, state, request.target());
      store.advance(patientId, state.revision(), true);
      return new Mutation(view(new Schedule(state.id(), patientId, state.timezone(),
          state.revision(), state.revision())), null, publication);
    });
  }

  @Override
  @Transactional(readOnly = true)
  public List<ScheduledTask> tasks(UUID actorId, UUID patientId, Instant from, Instant until) {
    authorization.requirePatientPermission(actorId, patientId, "task.read");
    if (from == null || until == null || !until.isAfter(from)
        || Duration.between(from, until).compareTo(Duration.ofDays(32)) > 0) {
      throw new PlanRejected("INVALID_RANGE");
    }
    return store.tasks(patientId, from, until);
  }

  private Mutation mutate(UUID actorId, UUID patientId, String key, Object request,
      String timezone, Function<Schedule, Mutation> action) {
    authorization.requirePatientPermission(actorId, patientId, "plan.manage");
    if (key == null || !key.matches("[A-Za-z0-9_-]{1,128}")) throw new PlanRejected("INVALID_IDEMPOTENCY_KEY");
    String fingerprint = fingerprints.hash(request);
    var replay = replay(actorId, patientId, key, fingerprint);
    if (replay != null) return replay;
    if (timezone != null) rule(() -> ManagementSchedulePolicy.zone(timezone));
    if (timezone == null && store.schedule(patientId).isEmpty()) throw new PlanRejected("PLAN_NOT_FOUND");
    Schedule state = store.lockSchedule(patientId, timezone);
    // Same-patient concurrent requests serialize before testing the durable replay result again.
    replay = replay(actorId, patientId, key, fingerprint);
    if (replay != null) return replay;
    authorization.requirePatientPermission(actorId, patientId, "plan.manage");
    Mutation result = action.apply(state);
    store.saveRequest(actorId, patientId, key, fingerprint, result, clock.instant());
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() {
        LOG.info("Management plan operation committed actorId={} patientId={} scheduleId={}",
            actorId, patientId, state.id());
      }
    });
    return result;
  }

  private Mutation replay(UUID actorId, UUID patientId, String key, String fingerprint) {
    return store.request(actorId, key).map(saved -> {
      if (!saved.patientId().equals(patientId) || !saved.fingerprint().equals(fingerprint)) {
        throw new PlanRejected("IDEMPOTENCY_CONFLICT");
      }
      return saved.result();
    }).orElse(null);
  }

  private Mutation finish(UUID actorId, Schedule old, UUID planId, Target target) {
    long revision = old.revision() + 1;
    Schedule next = new Schedule(old.id(), old.patientId(), old.timezone(), revision,
        target == null ? old.publishedRevision() : Long.valueOf(revision));
    Publication publication = target == null ? null : queue(actorId, next, target);
    store.advance(old.patientId(), revision, target != null);
    return new Mutation(view(next), planId, publication);
  }

  private static void requireTargetForPublished(Schedule state, Target target) {
    if (state.publishedRevision() != null && target == null) throw new PlanRejected("BINDING_REQUIRED");
  }

  private PlanList view(Schedule state) {
    return new PlanList(state.id(), state.revision(), state.timezone(), store.plans(state.patientId()),
        Objects.equals(state.publishedRevision(), state.revision()) ? "QUEUED" : "NOT_PUBLISHED");
  }

  private Plan normalize(CreatePlan input) {
    return rule(() -> {
      String name = ManagementSchedulePolicy.text(input.planName(), 120, true);
      if (input.reminderMode() == null || !List.of("灯光 + 声音", "仅柔和灯光", "仅屏幕提示").contains(input.reminderMode())) {
        throw new IllegalArgumentException("INVALID_REMINDER_MODE");
      }
      if (input.medications() == null || input.medications().isEmpty() || input.medications().size() > 6) {
        throw new IllegalArgumentException("INVALID_MEDICATIONS");
      }
      List<Medication> meds = new ArrayList<>();
      for (Medication med : input.medications()) {
        if (med == null || med.dose() == null) throw new IllegalArgumentException("INVALID_MEDICATIONS");
        ManagementSchedulePolicy.medication(med.dose().quantity(), med.dose().unit(), med.slot(),
            med.times(), med.timesPerDay(), med.startDate(), med.endDate());
        String route = ManagementSchedulePolicy.text(med.route(), 40, true);
        if (!List.of("口服", "舌下含服", "嚼服", "温水冲服").contains(route)) throw new IllegalArgumentException("INVALID_ROUTE");
        String kind = ManagementSchedulePolicy.text(med.medicineKind(), 32, false);
        if (!kind.isEmpty() && !List.of("tablet", "capsule", "oval", "softgel", "triangle", "pinkTablet").contains(kind)) {
          throw new IllegalArgumentException("UNSUPPORTED_DEVICE_MEDICATION");
        }
        meds.add(new Medication(UUID.randomUUID().toString(),
            ManagementSchedulePolicy.text(med.name(), 120, true),
            ManagementSchedulePolicy.text(med.strength(), 80, false), med.dose(), route,
            "每日 " + med.times().size() + " 次", med.times().size(), med.times().stream().sorted().toList(),
            med.startDate(), med.endDate(), med.slot(),
            ManagementSchedulePolicy.text(med.instructions(), 500, false), kind.isEmpty() ? null : kind));
      }
      return new Plan(UUID.randomUUID(), 1, name, input.reminderMode(), meds, true);
    });
  }

  private Publication queue(UUID actorId, Schedule state, Target target) {
    var binding = devices.lockBinding(actorId, state.patientId(), target.deviceId(), target.bindingEpoch());
    List<Plan> enabled = store.plans(state.patientId()).stream().filter(Plan::enabled).toList();
    ZoneId zone = ManagementSchedulePolicy.zone(state.timezone());
    Instant now = clock.instant();
    LocalDate today = now.atZone(zone).toLocalDate();
    List<Medication> active = enabled.stream().flatMap(p -> p.medications().stream())
        .filter(m -> !m.endDate().isBefore(today)).toList();
    for (int i = 0; i < active.size(); i++) {
      Medication med = active.get(i);
      for (int j = 0; j < i; j++) {
        Medication other = active.get(j);
        if (med.slot().equals(other.slot()) && !med.startDate().isAfter(other.endDate())
            && !other.startDate().isAfter(med.endDate())) throw new PlanRejected("SLOT_CONFLICT");
      }
    }
    List<DevicePlanGateway.Task> commands = new ArrayList<>();
    List<ScheduledTask> tasks = new ArrayList<>();
    Instant validUntil = now.plus(Duration.ofMinutes(10));
    for (Plan plan : enabled) {
      for (Medication med : plan.medications()) {
        if (med.endDate().isBefore(today)) continue;
        rule(() -> { ManagementSchedulePolicy.deviceMedication(med.medicineKind(), med.dose().quantity(), med.dose().unit()); return null; });
        if (med.endDate().isAfter(today.plusDays(366))) throw new PlanRejected("PLAN_TOO_LARGE");
        Instant medUntil = med.endDate().plusDays(1).atStartOfDay(zone).toInstant();
        if (medUntil.isAfter(validUntil)) validUntil = medUntil;
        LocalDate start = med.startDate().isBefore(today) ? today : med.startDate();
        for (LocalDate day = start; !day.isAfter(med.endDate()); day = day.plusDays(1)) {
          for (String time : med.times()) {
            LocalDate date = day;
            Instant scheduled = rule(() -> ManagementSchedulePolicy.occurrence(date, time, zone));
            if (scheduled.isBefore(now)) continue;
            if (commands.size() >= 5000) throw new PlanRejected("PLAN_TOO_LARGE");
            Instant end = scheduled.plus(Duration.ofMinutes(30));
            if (end.isAfter(medUntil)) end = medUntil;
            UUID taskId = stable(plan.id() + ":" + med.id() + ":" + scheduled);
            UUID batchId = stable(state.id() + ":" + scheduled);
            commands.add(new DevicePlanGateway.Task(batchId, taskId, med.slot(), med.medicineKind(),
                scheduled, end, med.dose().quantity(), med.dose().unit(), med.instructions()));
            tasks.add(new ScheduledTask(taskId, plan.id(), UUID.fromString(med.id()), med.slot(),
                med.name(), med.dose().quantity(), med.dose().unit(), scheduled, end));
          }
        }
      }
    }
    commands.sort(Comparator.comparing(DevicePlanGateway.Task::scheduledAt).thenComparingInt(DevicePlanGateway.Task::slot));
    long previous = store.latestVersion(binding.deviceId(), binding.bindingEpoch());
    long version = Math.addExact(previous, 1);
    var command = new DevicePlanGateway.Command(binding.bindingEpoch(), state.id(), version,
        previous == 0 ? null : previous, commands.isEmpty() ? "PAUSE" : "REPLACE",
        commands.isEmpty() ? "PAUSED" : "UPDATED", "人工核对的管理端计划", "用药计划",
        now, validUntil, state.timezone(), commands);
    UUID commandId = UUID.randomUUID();
    Instant expiresAt = now.plus(Duration.ofMinutes(10));
    store.savePublication(UUID.randomUUID(), state.patientId(), actorId, binding.deviceId(), command, tasks, now);
    devices.enqueue(binding, commandId, now, expiresAt, command);
    return new Publication(commandId, binding.deviceId(), binding.bindingEpoch(), version, "QUEUED", expiresAt);
  }

  private static UUID stable(String value) { return UUID.nameUUIDFromBytes(value.getBytes(StandardCharsets.UTF_8)); }

  private static <T> T rule(java.util.function.Supplier<T> action) {
    try { return action.get(); }
    catch (IllegalArgumentException invalid) { throw new PlanRejected(invalid.getMessage()); }
  }
}
