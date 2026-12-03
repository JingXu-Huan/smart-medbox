import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import mqtt from "mqtt";
import { setTimeout as pause } from "node:timers/promises";
import { activeTask, canConfirm, readDemoPlan } from "../src/device/intake.ts";

const url = process.env.DEMO_HTTP_URL ?? "http://127.0.0.1:8080";
const broker = process.env.DEMO_WS_URL ?? "ws://127.0.0.1:8083/mqtt";
const admin = process.env.DEMO_ADMIN_TOKEN;
const password = process.env.DEMO_DEVICE_TOKEN;
assert.ok(admin && password, "Set DEMO_ADMIN_TOKEN and DEMO_DEVICE_TOKEN");
const deviceId = "demo-box-01";
const topic = (name) => `medbox/${deviceId}/${name}`;
const request = (path, body, token = admin) =>
  fetch(`${url}/api/v1/demo/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(5000),
  });

const client = mqtt.connect(broker, {
  clientId: deviceId,
  username: deviceId,
  password,
  protocolVersion: 5,
  reconnectPeriod: 0,
  connectTimeout: 4000,
});
const session = randomUUID();
const envelope = (type, data, eventSeq) => ({
  type,
  data,
  eventSeq,
  schemaVersion: "1.0",
  deviceId,
  messageId: randomUUID(),
  connectionId: session,
  occurredAt: new Date().toISOString(),
});
const send = (suffix, message) =>
  client.publishAsync(topic(suffix), JSON.stringify(message), { qos: 1 });
async function record(plan, target) {
  for (let i = 0; i < 25; i++) {
    const r = await request("records");
    assert.equal(r.status, 200);
    const matches = (await r.json()).filter((x) => x.planId === plan);
    assert.ok(matches.length <= 1, "A plan must not have multiple result rows");
    if (matches[0]?.status === target) return matches[0];
    await pause(200);
  }
  throw new Error(`Expected ${target} for ${plan}`);
}
let timer;
try {
  await once(client, "connect");
  assert.equal((await request("records", undefined, password)).status, 401);
  assert.equal(
    (await request("plans", { slot: 2, reviewed: false })).status,
    400,
  );
  assert.equal(
    (await client.subscribeAsync(topic("cmd/plan"), { qos: 1 }))[0].qos,
    1,
  );
  const command = new Promise((resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error("No plan delivered over MQTT")),
      10000,
    );
    client.once("message", (name, payload) => {
      if (topic("cmd/plan") === name)
        resolve(readDemoPlan(payload.toString(), Date.now()));
    });
  });
  const response = await request("plans", { slot: 2, reviewed: true });
  assert.equal(response.status, 202);
  const { planId } = await response.json();
  const plan = await command;
  assert.equal(plan?.planId, planId);
  const meta = { bindingEpoch: 1, planId, planVersion: plan.version };
  await send(
    "event/ack",
    envelope("PLAN_ACK", {
      ...meta,
      commandId: plan.commandId,
      result: "APPLIED",
      reasonCode: null,
    }),
  );
  await record(planId, "APPLIED");
  await pause(
    Math.max(0, Date.parse(plan.task.scheduledAt) - Date.now()) + 100,
  );
  assert.equal(activeTask(plan, Date.now())?.slot, 2);
  assert.equal(canConfirm(plan, Date.now(), true, 2, false), false);
  assert.equal(canConfirm(plan, Date.now(), true, 2, true), true);
  const data = {
    ...meta,
    taskId: plan.task.taskId,
    slot: 2,
    quantity: "1",
    unit: "片",
    source: "DEVICE_SELF",
  };
  await send(
    "event/intake",
    envelope("INTAKE_CONFIRMED", { ...data, slot: 3 }, 1),
  );
  await pause(500);
  await record(planId, "APPLIED");
  const intake = envelope("INTAKE_CONFIRMED", data, 2);
  await send("event/intake", intake);
  const first = await record(planId, "INTAKE_CONFIRMED");
  await send("event/intake", intake);
  await send("event/intake", envelope("INTAKE_CONFIRMED", data, 3));
  await pause(500);
  const after = await record(planId, "INTAKE_CONFIRMED");
  assert.equal(first.confirmedAt, after.confirmedAt);
  assert.equal(first.receivedAt, after.receivedAt);
  console.log(
    "PASS: publish → MQTT plan → applied → correct timed compartment → intake → stored query, with rejection and deduplication.",
  );
} finally {
  clearTimeout(timer);
  client.end(true);
}
