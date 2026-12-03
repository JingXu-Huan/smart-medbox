package io.github.jingxuhuan.medbox.prescription.internal.infra;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doThrow;

import io.github.jingxuhuan.medbox.device.external.DeviceManagement;
import io.github.jingxuhuan.medbox.device.external.DeviceManagementRejected;
import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway;
import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.inventory.external.ManagementInventory;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans.*;
import io.github.jingxuhuan.medbox.prescription.external.PlanRejected;
import io.github.jingxuhuan.medbox.report.external.ManagementReports;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabase;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabaseConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.AopTestUtils;

/** Uses CI PostgreSQL and real service transactions; synthetic data only. */
@SpringBootTest(properties = "medbox.device.jwt.secret=synthetic-management-integration-secret-at-least-32-bytes")
@Import(FixtureDatabaseConfiguration.class)
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class ManagementBackendIntegrationTest {
  @Autowired FixtureDatabase fixtures;
  @Autowired ManagementPlans plans;
  @Autowired DeviceManagement deviceManagement;
  @Autowired ManagementFollowUps followUps;
  @Autowired ManagementInventory inventory;
  @Autowired ManagementReports reports;
  @MockitoSpyBean DevicePlanGateway gateway;
  UUID patient;
  String deviceId;

  @BeforeEach void seed() {
    patient = UUID.randomUUID();
    deviceId = "management-" + UUID.randomUUID();
    fixtures.update("INSERT INTO app_user(id, display_name) VALUES (?, 'Synthetic Patient')", patient);
    fixtures.update("INSERT INTO user_role_assignment(id, user_id, role_code, granted_by) VALUES (?, ?, 'MANAGER', ?)",
        UUID.randomUUID(), patient, patient);
    fixtures.update("INSERT INTO device(id, patient_id, binding_epoch) VALUES (?, ?, 1)", deviceId, patient);
    fixtures.update("INSERT INTO device_binding(id, device_id, binding_epoch, patient_id, bound_by) VALUES (?, ?, 1, ?, ?)",
        UUID.randomUUID(), deviceId, patient, patient);
  }

  @AfterEach void cleanup() {
    fixtures.update("DELETE FROM follow_up_action WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM follow_up_issue WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM device_reminder_preference WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM message_outbox WHERE device_id = ?", deviceId);
    fixtures.update("DELETE FROM plan_task WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM plan_version WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM management_plan_request WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM management_plan_revision WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM management_schedule WHERE patient_id = ?", patient);
    fixtures.update("DELETE FROM device_binding WHERE device_id = ?", deviceId);
    fixtures.update("DELETE FROM device WHERE id = ?", deviceId);
    fixtures.update("DELETE FROM user_role_assignment WHERE user_id = ?", patient);
    fixtures.update("DELETE FROM app_user WHERE id = ?", patient);
  }

  @Test void publishingIsIdempotentAndPausePreservesImmutableHistory() {
    CreatePlan input = input(target(), "tablet", true);
    Mutation first = plans.create(patient, patient, "create-1", input);
    assertEquals(first, plans.create(patient, patient, "create-1", input));
    assertEquals("QUEUED", first.publication().status());
    assertEquals(1, count("message_outbox", "device_id", deviceId));
    assertEquals(1L, first.publication().planVersion());
    Plan plan = first.state().plans().getFirst();
    Mutation paused = plans.setEnabled(patient, patient, plan.id(), "pause-1", new SetEnabled(1L, false, target()));
    assertEquals(2L, paused.publication().planVersion());
    assertEquals(2, count("management_plan_revision", "patient_id", patient));
    assertEquals("PAUSE", fixtures.queryForObject("SELECT snapshot ->> 'action' FROM plan_version WHERE patient_id = ? AND version = 2", String.class, patient));
    assertEquals(2, count("message_outbox", "device_id", deviceId));
    assertThrows(PlanRejected.class, () -> plans.setEnabled(patient, patient, plan.id(), "stale", new SetEnabled(1L, true, target())));
  }

  @Test void outboxFailureRollsBackPlanTasksRevisionAndIdempotencyResult() {
    // Stubbing must not invoke the MANDATORY transaction interceptor on the Spring proxy.
    DevicePlanGateway targetGateway = AopTestUtils.getUltimateTargetObject(gateway);
    var failure = new IllegalStateException("synthetic-outbox-failure");
    doThrow(failure).when(targetGateway).enqueue(any(), any(), any(), any(), any());
    assertSame(failure, assertThrows(IllegalStateException.class,
        () -> plans.create(patient, patient, "rollback", input(target(), "tablet", true))));
    assertEquals(0, count("management_schedule", "patient_id", patient));
    assertEquals(0, count("management_plan_revision", "patient_id", patient));
    assertEquals(0, count("management_plan_request", "patient_id", patient));
    assertEquals(0, count("plan_version", "patient_id", patient));
    assertEquals(0, count("plan_task", "patient_id", patient));
    assertEquals(0, count("message_outbox", "device_id", deviceId));
  }

  @Test void savesWithoutBindingButNeverPublishesAnUnmappedOrUnreviewedMedicine() {
    assertThrows(PlanRejected.class, () -> plans.create(patient, patient, "unreviewed", input(null, null, false)));
    Mutation saved = plans.create(patient, patient, "save", input(null, null, true));
    assertNull(saved.publication());
    assertEquals("NOT_PUBLISHED", saved.state().deliveryStatus());
    assertThrows(PlanRejected.class, () -> plans.publish(patient, patient, "publish",
        new Publish(saved.state().scheduleRevision(), target())));
    assertEquals(0, count("message_outbox", "device_id", deviceId));
    assertEquals(0, count("plan_version", "patient_id", patient));
  }

  @Test void changedBindingAndRevokedRoleAreRejectedEvenOnReplay() {
    Mutation first = plans.create(patient, patient, "save", input(null, "tablet", true));
    assertThrows(DeviceManagementRejected.class, () -> plans.publish(patient, patient, "old-binding",
        new Publish(first.state().scheduleRevision(), new Target(deviceId, 2L))));
    fixtures.update("UPDATE user_role_assignment SET revoked_by = ?, revoked_at = now() WHERE user_id = ?", patient, patient);
    assertThrows(AuthorizationException.class, () -> plans.create(patient, patient, "save", input(null, "tablet", true)));
    assertThrows(AuthorizationException.class, () -> plans.list(patient, UUID.randomUUID()));
  }

  @Test void snoozeExpiresAndResolveNeverCountsAsDose() {
    UUID issue = UUID.randomUUID();
    fixtures.update("""
        INSERT INTO follow_up_issue(id, patient_id, source_event_id, slot, level, title, detail, occurred_at)
        VALUES (?, ?, ?, 2, 'warn', 'Synthetic issue', 'Synthetic evidence', now())
        """, issue, patient, UUID.randomUUID());
    var snooze = new ManagementFollowUps.ActionChange(0L, "SNOOZE");
    var snoozed = followUps.act(patient, patient, issue, "snooze", snooze);
    assertEquals(snoozed, followUps.act(patient, patient, issue, "snooze", snooze));
    assertEquals(0, followUps.list(patient, patient).items().size());
    fixtures.update("UPDATE follow_up_issue SET snoozed_until = now() - interval '1 minute' WHERE id = ?", issue);
    assertEquals(1, followUps.list(patient, patient).items().size());
    var resolved = followUps.act(patient, patient, issue, "resolve", new ManagementFollowUps.ActionChange(1L, "RESOLVE"));
    assertFalse(resolved.countsAsDose());
    assertEquals(0, followUps.list(patient, patient).items().size());
    assertEquals(2, count("follow_up_action", "patient_id", patient));
    assertNull(reports.today(patient, patient, "Asia/Shanghai").confirmedDoses());
  }

  @Test void settingsUseOptimisticRevisionAndUnknownDataStaysUnknown() {
    assertEquals("NOT_CONFIGURED", deviceManagement.reminders(patient, patient).deliveryStatus());
    var change = new DeviceManagement.ReminderChange(0L, false, true);
    assertEquals("SAVED_NOT_APPLIED", deviceManagement.saveReminders(patient, patient, change).deliveryStatus());
    assertThrows(DeviceManagementRejected.class, () -> deviceManagement.saveReminders(patient, patient, change));
    var chart = reports.charts(patient, patient, "Asia/Shanghai", "30d");
    assertEquals(30, chart.series().size());
    assertNull(chart.onTimeRate());
    assertTrue(chart.series().stream().allMatch(day -> day.rate() == null));
    var slots = inventory.slots(patient, patient).slots();
    assertEquals(List.of(1, 2, 3, 4, 5, 6), slots.stream().map(ManagementInventory.Slot::slot).toList());
    assertTrue(slots.stream().allMatch(slot -> slot.remain() == null && slot.max() == null));
  }

  private Target target() { return new Target(deviceId, 1L); }
  private CreatePlan input(Target target, String kind, boolean reviewed) {
    LocalDate tomorrow = LocalDate.now(ZoneId.of("Asia/Shanghai")).plusDays(1);
    return new CreatePlan("Synthetic plan", "灯光 + 声音", List.of(new Medication("client-temp-id", "Synthetic tablet",
        "synthetic strength", new Dose("1", "片"), "口服", "ignored display text", 1, List.of("08:00"),
        tomorrow, tomorrow.plusDays(2), 1, "Synthetic instruction", kind)), "Asia/Shanghai", reviewed, target);
  }
  private int count(String table, String column, Object value) {
    // table and column come exclusively from constant strings in this test.
    return fixtures.queryForObject("SELECT count(*) FROM " + table + " WHERE " + column + " = ?", Integer.class, value);
  }
}
