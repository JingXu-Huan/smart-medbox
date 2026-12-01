import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, demoReducer } from "../src/device/model.ts";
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
    [1440, 1000, [3.8, -17, 14]],
    [390, 844, [3.8, -17, 14]],
    [844, 390, [0.01, -24, 0.01]],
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
