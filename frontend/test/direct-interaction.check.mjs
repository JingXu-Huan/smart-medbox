import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  demoReducer,
  feedbackCues,
  slotWeightGrams,
  formatWeight,
  summarizeActivePlan,
  MAX_SLOT_PILLS,
} from "../src/device/model.ts";
import { PointerGesture } from "../src/components/pointerGesture.ts";
import * as THREE from "three";
import {
  getMedboxFrameDistance,
  medboxFramePoints,
} from "../src/components/cameraFrame.ts";

const toggle = (state, slot) => demoReducer(state, { type: "toggle", slot });
const key = (state, key) => demoReducer(state, { type: "key", key });
const point = (x, y, pointerId = 1) => ({ clientX: x, clientY: y, pointerId });
const lid = { type: "toggle", slot: 2 };

test("closest camera framing keeps the body and raised lids visible across aspect ratios and rotations", () => {
  for (const [width, height, position] of [
    [914, 773, [3.8, 14, 17]],
    [390, 844, [3.8, 14, 17]],
    [1600, 650, [14, 8, 12]],
    [914, 773, [18, 4, 0]],
    [390, 844, [0.01, 24, 0.01]],
  ]) {
    const target = new THREE.Vector3(0, 1.3, 0);
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(...position);
    camera.lookAt(target);
    const distance = getMedboxFrameDistance(camera, target, width, height);
    const direction = camera.position.clone().sub(target).normalize();
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.updateMatrixWorld();
    for (const point of medboxFramePoints) {
      const projected = point.clone().project(camera);
      assert.ok(
        Math.abs(projected.x) <= 1 &&
          Math.abs(projected.y) <= 1 &&
          Math.abs(projected.z) <= 1,
        `clipped at ${width}x${height}, view ${position}`,
      );
    }
  }
});

test("two lids stay independent when opening, browsing and returning", () => {
  let state = toggle(toggle(initialState, 1), 2);
  assert.equal(state.slots[1].open, true);
  assert.equal(state.slots[2].open, true);
  state = key(state, "up");
  assert.equal(state.selected, 1);
  state = key(state, "back");
  assert.equal(state.slots[1].open, false);
  assert.equal(state.slots[2].open, true);
  assert.equal(initialState.slots[1].open, false);
});
test("closed lid cannot be confirmed; reopening starts a fresh demo", () => {
  assert.equal(key(initialState, "confirm").slots[2].confirmed, false);
  let state = key(toggle(initialState, 2), "confirm");
  assert.equal(state.slots[2].confirmed, true);
  assert.equal(state.slots[2].open, false);
  state = toggle(state, 2);
  assert.equal(state.slots[2].open, true);
  assert.equal(state.slots[2].confirmed, false);
});
test("confirmation closes only the displayed slot and repeat confirmation is stable", () => {
  const before = toggle(toggle(initialState, 1), 2);
  const state = key(before, "confirm");
  assert.equal(state.selected, 2);
  assert.equal(state.slots[2].open, false);
  assert.equal(state.slots[2].confirmed, true);
  assert.equal(state.slots[1].open, true);
  assert.equal(before.slots[2].open, true);
  assert.deepEqual(key(state, "confirm"), state);
});
test("four keys wrap through slots without resetting other lids", () => {
  const state = toggle(initialState, 6);
  assert.equal(key(state, "down").selected, 1);
  assert.equal(key(key(state, "down"), "up").selected, 6);
  assert.equal(key(state, "down").slots[6].open, true);
});
test("small pointer jitter activates only the same target", () => {
  const gesture = new PointerGesture();
  gesture.begin(point(10, 10), lid);
  assert.deepEqual(gesture.finish(point(12, 13), { ...lid }), lid);
  gesture.begin(point(10, 10), lid);
  assert.equal(
    gesture.finish(point(10, 10), { type: "toggle", slot: 3 }),
    null,
  );
});
test("native pointer coordinates can be inherited rather than enumerable", () => {
  const gesture = new PointerGesture();
  const browserEvent = Object.create(point(10, 10));
  gesture.begin(browserEvent, lid);
  assert.deepEqual(gesture.finish(point(10, 10), lid), lid);
});
test("a drag returning to its start and a cancelled pinch do not click", () => {
  const gesture = new PointerGesture();
  gesture.begin(point(10, 10), lid);
  gesture.move(point(30, 10));
  assert.equal(gesture.finish(point(10, 10), lid), null);
  gesture.begin(point(10, 10), lid);
  gesture.cancel();
  assert.equal(gesture.finish(point(10, 10), lid), null);
  gesture.begin(point(10, 10), lid);
  assert.equal(gesture.finish(point(10, 10, 2), lid), null);
});
test("audio cues follow lid and key outcomes", () => {
  const cues = (state, action) => feedbackCues(state, action);
  const opened = toggle(initialState, 2);
  assert.deepEqual(cues(initialState, { type: "toggle", slot: 2 }), [
    "lidOpen",
  ]);
  assert.deepEqual(cues(opened, { type: "toggle", slot: 2 }), ["lidClose"]);
  assert.deepEqual(cues(opened, { type: "key", key: "confirm" }), [
    "key",
    "lidClose",
    "confirm",
  ]);
  assert.deepEqual(cues(initialState, { type: "key", key: "confirm" }), [
    "key",
    "reject",
  ]);
  const confirmed = key(opened, "confirm");
  assert.deepEqual(cues(confirmed, { type: "key", key: "confirm" }), ["key"]);
  assert.deepEqual(cues(opened, { type: "key", key: "back" }), [
    "key",
    "lidClose",
  ]);
  assert.deepEqual(cues(initialState, { type: "key", key: "back" }), ["key"]);
  assert.deepEqual(cues(opened, { type: "key", key: "down" }), ["key"]);
  assert.deepEqual(cues(initialState, { type: "select", slot: 4 }), []);
});
test("picking, placing, taking pills enforces single medicine per slot and updates weight", () => {
  // Start on slot 3 (empty: 0.0 g)
  let state = initialState;
  assert.equal(slotWeightGrams(state.slots[3]), 0);
  assert.equal(formatWeight(slotWeightGrams(state.slots[2])), "1.0 g");

  // Pick a capsule from tray, toggling same tray cancels holding
  state = demoReducer(state, { type: "pick", medicine: "capsule" });
  assert.equal(state.holding, "capsule");
  assert.deepEqual(
    feedbackCues(initialState, { type: "pick", medicine: "capsule" }),
    ["pick"],
  );
  assert.equal(
    demoReducer(state, { type: "pick", medicine: "capsule" }).holding,
    null,
  );

  // Placing into closed slot 3 is rejected
  assert.deepEqual(feedbackCues(state, { type: "place", slot: 3 }), ["reject"]);
  assert.equal(
    demoReducer(state, { type: "place", slot: 3 }).slots[3].pills.length,
    0,
  );

  // Open slot 3 and place 2 capsules (1.6g)
  state = toggle(state, 3);
  assert.deepEqual(feedbackCues(state, { type: "place", slot: 3 }), ["place"]);
  state = demoReducer(state, { type: "place", slot: 3 });
  state = demoReducer(state, { type: "place", slot: 3 });
  assert.equal(state.slots[3].medicine, "capsule");
  assert.equal(slotWeightGrams(state.slots[3]), 1.6);

  // Mixing a different medicine into non-empty slot 3 is rejected
  state = demoReducer(state, { type: "pick", medicine: "oval" });
  assert.deepEqual(feedbackCues(state, { type: "place", slot: 3 }), ["reject"]);
  assert.equal(
    demoReducer(state, { type: "place", slot: 3 }).slots[3].pills.length,
    2,
  );

  // Taking pills updates weight; once empty, another medicine can be placed
  assert.deepEqual(feedbackCues(state, { type: "take", slot: 3, index: 0 }), [
    "take",
  ]);
  state = demoReducer(state, { type: "take", slot: 3, index: 0 });
  assert.equal(slotWeightGrams(state.slots[3]), 0.8);
  state = demoReducer(state, { type: "take", slot: 3 });
  assert.equal(slotWeightGrams(state.slots[3]), 0);
  assert.equal(state.slots[3].medicine, "capsule");

  // Now slot 3 is empty, placing oval reassigns the slot to oval
  state = demoReducer(state, { type: "place", slot: 3 });
  assert.equal(state.slots[3].medicine, "oval");
  assert.equal(slotWeightGrams(state.slots[3]), 0.3);

  // Filling to capacity rejects further placement
  while (state.slots[3].pills.length < MAX_SLOT_PILLS) {
    state = demoReducer(state, { type: "place", slot: 3 });
  }
  assert.deepEqual(feedbackCues(state, { type: "place", slot: 3 }), ["reject"]);
  assert.equal(
    demoReducer(state, { type: "place", slot: 3 }).slots[3].pills.length,
    MAX_SLOT_PILLS,
  );
});
test("configuring slot medicine sets a single medicine, clamps count, and clears cleanly", () => {
  let state = demoReducer(initialState, {
    type: "configureSlot",
    slot: 4,
    medicine: "capsule",
    count: 3,
  });
  assert.equal(state.selected, 4);
  assert.equal(state.slots[4].medicine, "capsule");
  assert.equal(state.slots[4].pills.length, 3);
  assert.equal(slotWeightGrams(state.slots[4]), 2.4);
  assert.deepEqual(
    feedbackCues(initialState, {
      type: "configureSlot",
      slot: 4,
      medicine: "tablet",
      count: 2,
    }),
    ["place"],
  );
  assert.deepEqual(
    feedbackCues(state, {
      type: "configureSlot",
      slot: 4,
      medicine: "capsule",
      count: 1,
    }),
    ["take"],
  );
  const clamped = demoReducer(state, {
    type: "configureSlot",
    slot: 4,
    medicine: "oval",
    count: 10,
  });
  assert.equal(clamped.slots[4].medicine, "oval");
  assert.equal(clamped.slots[4].pills.length, MAX_SLOT_PILLS);

  const cleared = demoReducer(clamped, {
    type: "configureSlot",
    slot: 4,
    medicine: null,
    count: 0,
  });
  assert.equal(cleared.slots[4].medicine, null);
  assert.equal(cleared.slots[4].pills.length, 0);
  assert.equal(slotWeightGrams(cleared.slots[4]), 0);
});
test("active medication plan summarizes compactly and updates via applyPlan", () => {
  const initialSummary = summarizeActivePlan(initialState.activePlan);
  assert.equal(initialSummary.active, true);
  assert.equal(initialSummary.badge, "计划 v3");
  assert.match(initialSummary.summary, /08:00 1仓×1粒/);

  const dispatched = demoReducer(initialState, {
    type: "applyPlan",
    plan: {
      planId: "plan-srv-9",
      planVersion: 5,
      status: "ACTIVE",
      source: "backend",
      title: "高血压早晚计划",
      tasks: [
        { taskId: "a", slot: 1, timeLabel: "07:30", quantity: "1", unit: "粒" },
        { taskId: "b", slot: 2, timeLabel: "12:00", quantity: "2", unit: "片" },
        { taskId: "c", slot: 3, timeLabel: "18:00", quantity: "1", unit: "片" },
        { taskId: "d", slot: 4, timeLabel: "21:30", quantity: "1", unit: "粒" },
      ],
    },
  });
  const updatedSummary = summarizeActivePlan(dispatched.activePlan);
  assert.equal(updatedSummary.badge, "计划 v5");
  assert.match(updatedSummary.summary, /\+1项$/);

  const paused = demoReducer(dispatched, {
    type: "applyPlan",
    plan: { ...dispatched.activePlan, planVersion: 6, status: "PAUSED" },
  });
  assert.equal(summarizeActivePlan(paused.activePlan).active, false);
  assert.equal(summarizeActivePlan(paused.activePlan).badge, "暂停 v6");
});
