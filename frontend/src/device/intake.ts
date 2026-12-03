export const deviceId = "demo-box-01";

export interface DemoTask {
  taskId: string;
  slot: number;
  scheduledAt: string;
  windowEnd: string;
  quantity: "1";
  unit: "片";
}

export interface DemoPlan {
  commandId: string;
  planId: string;
  version: number;
  task: DemoTask;
}

const millis = (iso: unknown) =>
  typeof iso === "string" && iso.endsWith("Z") ? Date.parse(iso) : NaN;
const uuid = (value: unknown) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);

export function readDemoPlan(raw: string, now: number): DemoPlan | null {
  try {
    const m = JSON.parse(raw);
    const d = m.data;
    if (!Array.isArray(d.tasks) || d.tasks.length !== 1) return null;
    const t = d.tasks[0];
    if (
      m.schemaVersion !== "1.0" ||
      m.type !== "PLAN_COMMAND" ||
      m.deviceId !== deviceId ||
      m.connectionId !== null ||
      !uuid(m.messageId) ||
      !uuid(d.planId) ||
      !uuid(t.taskId) ||
      d.bindingEpoch !== 1 ||
      d.action !== "REPLACE" ||
      d.timezone !== "Asia/Shanghai" ||
      !Number.isSafeInteger(d.planVersion) ||
      d.planVersion < 1 ||
      !Number.isInteger(t.slot) ||
      t.slot < 1 ||
      t.slot > 6 ||
      t.quantity !== "1" ||
      t.unit !== "片" ||
      !(
        millis(m.occurredAt) <= now + 5000 &&
        now < millis(m.expiresAt) &&
        millis(d.effectiveAt) <= millis(t.scheduledAt) &&
        millis(m.expiresAt) <= millis(t.windowEnd) &&
        millis(t.scheduledAt) < millis(t.windowEnd) &&
        millis(t.windowEnd) <= millis(d.validUntil)
      )
    )
      return null;
    return {
      commandId: m.messageId,
      planId: d.planId,
      version: d.planVersion,
      task: {
        taskId: t.taskId,
        slot: t.slot,
        scheduledAt: t.scheduledAt,
        windowEnd: t.windowEnd,
        quantity: "1",
        unit: "片",
      },
    };
  } catch {
    return null;
  }
}

export function activeTask(plan: DemoPlan | null, now: number) {
  if (!plan) return null;
  return now >= millis(plan.task.scheduledAt) &&
    now <= millis(plan.task.windowEnd)
    ? plan.task
    : null;
}

export function canConfirm(
  plan: DemoPlan | null,
  now: number,
  connected: boolean,
  selected: number,
  open: boolean,
) {
  return connected && open && activeTask(plan, now)?.slot === selected;
}
