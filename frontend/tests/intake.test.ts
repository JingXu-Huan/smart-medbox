import assert from "node:assert/strict";
import test from "node:test";
import { activeTask, canConfirm, readDemoPlan } from "../src/device/intake.ts";

const now = Date.parse("2026-11-30T00:00:00Z");
const at = (offset: number) => new Date(now + offset).toISOString();
const ids = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
function command() {
  return {
    schemaVersion: "1.0",
    type: "PLAN_COMMAND",
    deviceId: "demo-box-01",
    messageId: ids[0],
    connectionId: null,
    occurredAt: at(0),
    expiresAt: at(15000),
    data: {
      planId: ids[1],
      bindingEpoch: 1,
      planVersion: 1,
      action: "REPLACE",
      effectiveAt: at(0),
      validUntil: at(135000),
      timezone: "Asia/Shanghai",
      tasks: [
        {
          taskId: ids[2],
          slot: 2,
          scheduledAt: at(15000),
          windowEnd: at(135000),
          quantity: "1",
          unit: "片",
        },
      ],
    },
  };
}

test("authored command is applied only to its bound synthetic device and valid slot", () => {
  assert.equal(readDemoPlan(JSON.stringify(command()), now)?.task.slot, 2);
  const wrongSlot = command();
  wrongSlot.data.tasks[0].slot = 7;
  assert.equal(readDemoPlan(JSON.stringify(wrongSlot), now), null);
  assert.equal(
    readDemoPlan(
      JSON.stringify({ ...command(), deviceId: "another-device" }),
      now,
    ),
    null,
  );
  assert.equal(readDemoPlan(JSON.stringify(command()), now + 15000), null);
});

test("the reminder window never authorizes the wrong, closed, or offline compartment", () => {
  const plan = readDemoPlan(JSON.stringify(command()), now);
  assert.ok(plan);
  assert.equal(activeTask(plan, now), null);
  assert.equal(activeTask(plan, now + 15000)?.slot, 2);
  assert.equal(canConfirm(plan, now + 15000, true, 2, true), true);
  assert.equal(canConfirm(plan, now + 15000, true, 3, true), false);
  assert.equal(canConfirm(plan, now + 15000, true, 2, false), false);
  assert.equal(canConfirm(plan, now + 15000, false, 2, true), false);
  assert.equal(canConfirm(plan, now + 136000, true, 2, true), false);
});
