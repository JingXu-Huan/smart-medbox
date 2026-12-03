import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildDeviceWsUrl,
  parseServerMessage,
} from "../src/protocol/websocket.ts";
import {
  demoReducer,
  initialState,
  medicineCatalog,
  medicineKinds,
  slotWeightGrams,
} from "../src/device/model.ts";
import {
  applyServerPlanCommand,
  buildDeviceStatusData,
  buildSlotTelemetryData,
  createSimulatedGuardianMessage,
  createSimulatedPlanCommand,
  createSimulatedRemindCommand,
  evaluateConfirmKey,
  evaluateMissedTasks,
} from "../src/device/protocolBridge.ts";

test("buildDeviceWsUrl validates deviceId and appends optional ticket", () => {
  assert.equal(
    buildDeviceWsUrl("ws://127.0.0.1:8080/", "demo-box_01"),
    "ws://127.0.0.1:8080/ws/device/demo-box_01",
  );
  assert.equal(
    buildDeviceWsUrl("ws://127.0.0.1:8080/ws/device", "demo-box-01", "t-123"),
    "ws://127.0.0.1:8080/ws/device/demo-box-01?ticket=t-123",
  );
  assert.throws(() => buildDeviceWsUrl("ws://127.0.0.1:8080", "bad/id"));
});

test("PLAN_COMMAND validates version, expiration, and produces APPLIED / REJECTED PLAN_ACK", () => {
  const now = new Date("2026-12-03T06:00:00Z");
  const cmd = createSimulatedPlanCommand({
    deviceId: "demo-box-01",
    bindingEpoch: 1,
    planVersion: 4,
    previousVersion: null,
    variant: "initial",
    now,
  });

  const applied = applyServerPlanCommand(initialState, cmd, now.toISOString());
  assert.equal(applied.ok, true);
  assert.equal(applied.ack.result, "APPLIED");
  assert.equal(applied.ack.planVersion, 4);

  const syncedState = demoReducer(initialState, {
    type: "applyPlan",
    plan: applied.ok ? applied.plan : null,
  });

  // Stale version in the same bindingEpoch is rejected.
  const stale = applyServerPlanCommand(syncedState, cmd, now.toISOString());
  assert.equal(stale.ok, false);
  assert.equal(stale.ack.result, "REJECTED");
  assert.equal(stale.ack.reasonCode, "STALE_VERSION");

  // Expired command is rejected.
  const expired = applyServerPlanCommand(
    initialState,
    cmd,
    new Date(now.getTime() + 20 * 60_000).toISOString(),
  );
  assert.equal(expired.ok, false);
  assert.equal(expired.ack.reasonCode, "EXPIRED");
});

test("INTAKE_CONFIRMED requires opening lid, taking pills, and pressing confirm key", () => {
  const now = new Date("2026-12-03T06:00:00Z");
  const planCmd = createSimulatedPlanCommand({
    deviceId: "demo-box-01",
    bindingEpoch: 1,
    planVersion: 4,
    previousVersion: null,
    variant: "initial",
    now,
  });
  const applied = applyServerPlanCommand(initialState, planCmd, now.toISOString());
  assert.equal(applied.ok, true);
  let state = demoReducer(initialState, {
    type: "applyPlan",
    plan: applied.plan,
  });

  const targetTask = state.activePlan.tasks[0]; // slot 2, quantity "2", tablet
  const remindCmd = createSimulatedRemindCommand({
    deviceId: "demo-box-01",
    bindingEpoch: 1,
    planId: state.activePlan.planId,
    planVersion: state.activePlan.planVersion,
    task: targetTask,
    now,
  });
  state = demoReducer(state, {
    type: "receiveReminder",
    reminder: {
      planId: remindCmd.data.planId,
      planVersion: remindCmd.data.planVersion,
      taskId: remindCmd.data.taskId,
      slot: remindCmd.data.slot,
      trigger: remindCmd.data.trigger,
      scheduledAt: remindCmd.data.scheduledAt,
      windowEnd: remindCmd.data.windowEnd,
      repeatIndex: remindCmd.data.repeatIndex,
      startedAt: now.toISOString(),
    },
    autoOpenLid: true,
  });
  assert.equal(state.slots[2].open, true);

  // Pressing confirm without taking pills is rejected.
  const beforeTake = evaluateConfirmKey(state, now.toISOString());
  assert.equal(beforeTake.kind, "REJECT_NO_PILL_TAKEN");

  // Taking 1 pill only updates slot count/weight (not yet confirmed).
  state = demoReducer(state, { type: "take", slot: 2 });
  const telemetry = buildSlotTelemetryData(state, "SLOT_CHANGED", [2], now.toISOString());
  assert.equal(telemetry.slots[0].pillCount, 1);
  assert.equal(telemetry.slots[0].weightGrams, "0.5");

  // Confirming after taking 1 out of 2 planned pills emits PARTIAL.
  const partialConfirm = evaluateConfirmKey(state, now.toISOString());
  assert.equal(partialConfirm.kind, "INTAKE_CONFIRMED");
  assert.equal(partialConfirm.intake.status, "PARTIAL");
  assert.equal(partialConfirm.intake.actualQuantity, "1");
  assert.equal(partialConfirm.intake.weightDeltaGrams, "-0.5");
  assert.equal(partialConfirm.intake.source, "DEVICE_SELF");

  // Taking the 2nd pill and confirming emits TAKEN.
  state = demoReducer(state, { type: "take", slot: 2 });
  const fullConfirm = evaluateConfirmKey(state, now.toISOString());
  assert.equal(fullConfirm.kind, "INTAKE_CONFIRMED");
  assert.equal(fullConfirm.intake.status, "TAKEN");
  assert.equal(fullConfirm.intake.actualQuantity, "2");
  assert.equal(fullConfirm.intake.weightDeltaGrams, "-1.0");
});

test("missed dose detection, guardian message parsing, and device status snapshot work end-to-end", () => {
  const now = new Date("2026-12-03T06:00:00Z");
  const planCmd = createSimulatedPlanCommand({
    deviceId: "demo-box-01",
    bindingEpoch: 1,
    planVersion: 4,
    previousVersion: null,
    variant: "initial",
    now,
  });
  const applied = applyServerPlanCommand(initialState, planCmd, now.toISOString());
  assert.equal(applied.ok, true);
  let state = demoReducer(initialState, {
    type: "applyPlan",
    plan: applied.plan,
  });

  // Before windowEnd -> no missed tasks.
  assert.equal(evaluateMissedTasks(state, now.toISOString()).length, 0);

  // After first task's windowEnd (+40 min) -> detects missed task on slot 2.
  const afterWindow = new Date(now.getTime() + 40 * 60_000).toISOString();
  const missed = evaluateMissedTasks(state, afterWindow);
  assert.equal(missed.length, 1);
  assert.equal(missed[0].slot, 2);
  assert.equal(missed[0].reason, "WINDOW_EXPIRED_NO_OPEN");
  assert.equal(missed[0].slotWeightGrams, "1.0");

  // Guardian message round-trips through parseServerMessage and unread status.
  const rawMsg = JSON.stringify(
    createSimulatedGuardianMessage({
      deviceId: "demo-box-01",
      bindingEpoch: 1,
      textContent: "记得按时吃药",
      priority: "URGENT",
      now,
    }),
  );
  const parsed = parseServerMessage(rawMsg);
  assert.ok(parsed && parsed.type === "GUARDIAN_MESSAGE");
  state = demoReducer(state, {
    type: "receiveGuardianMessage",
    message: parsed.data,
    deliveredAt: now.toISOString(),
  });
  const status = buildDeviceStatusData(state, {
    soundEnabled: true,
    nowIso: now.toISOString(),
  });
  assert.equal(status.unreadMessageCount, 1);
  assert.equal(status.appliedPlanVersion, 4);
});

test("six hardcoded medicines support configuration, weight telemetry, and PLAN_COMMAND validation", () => {
  assert.equal(medicineKinds.length, 6);
  let state = initialState;
  medicineKinds.forEach((kind, idx) => {
    const slot = idx + 1;
    const info = medicineCatalog[kind];
    assert.ok(info && info.weightGrams > 0 && info.defaultUnit.length > 0);
    state = demoReducer(state, {
      type: "configureSlot",
      slot,
      medicine: kind,
      count: 2,
    });
    assert.equal(
      slotWeightGrams(state.slots[slot]),
      Math.round(info.weightGrams * 20) / 10,
    );
  });

  const telemetry = buildSlotTelemetryData(state, "INITIAL_SYNC");
  assert.equal(telemetry.isFullSnapshot, true);
  assert.equal(telemetry.slots.length, 6);
  assert.equal(telemetry.slots[3].medicineKind, "softgel");
  assert.equal(telemetry.slots[3].weightGrams, "2.0");
  assert.equal(telemetry.slots[4].medicineKind, "triangle");
  assert.equal(telemetry.slots[4].weightGrams, "1.2");
  assert.equal(telemetry.slots[5].medicineKind, "pinkTablet");
  assert.equal(telemetry.slots[5].weightGrams, "0.8");
});
