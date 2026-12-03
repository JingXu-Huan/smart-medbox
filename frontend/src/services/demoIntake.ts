import mqtt from "mqtt";
import type { MqttClient } from "mqtt";
import { topicFor } from "../protocol/topics";
import { canConfirm, deviceId, readDemoPlan } from "../device/intake";
import type { DemoPlan } from "../device/intake";

const planKey = "medbox:demo:plan";
const seqKey = "medbox:demo:seq";

function envelope(type: string, connectionId: string, data: object) {
  return {
    schemaVersion: "1.0",
    type,
    deviceId,
    connectionId,
    data,
    messageId: crypto.randomUUID(),
    occurredAt: new Date().toISOString(),
  };
}

export class DemoDevice {
  private client: MqttClient | null = null;
  private session = "";
  private ready = false;
  private sending = false;
  plan: DemoPlan | null = null;

  connect(
    token: string,
    onStatus: (ready: boolean, detail: string) => void,
    onPlan: (plan: DemoPlan) => void,
  ) {
    if (!["127.0.0.1", "localhost"].includes(location.hostname)) {
      onStatus(false, "联网演示仅可在本机访问");
      return;
    }
    this.close();
    this.plan = null;
    const client = mqtt.connect(`ws://${location.hostname}:8083/mqtt`, {
      protocolVersion: 5,
      username: deviceId,
      password: token,
      clientId: deviceId,
      clean: true,
      reconnectPeriod: 0,
      connectTimeout: 4000,
    });
    this.client = client;
    client.on("connect", () => {
      if (this.client !== client) return;
      this.session = crypto.randomUUID();
      client.subscribe(
        topicFor(deviceId, "plan"),
        { qos: 1 },
        (error, grants) => {
          if (this.client !== client) return;
          this.ready = !error && grants?.[0]?.qos === 1;
          onStatus(
            this.ready,
            this.ready ? "设备已订阅计划" : "设备订阅被拒绝",
          );
        },
      );
    });
    client.on("message", (topic, raw) => {
      if (this.client !== client || topic !== topicFor(deviceId, "plan"))
        return;
      const plan = readDemoPlan(raw.toString(), Date.now());
      if (!plan) return;
      try {
        const saved = JSON.parse(localStorage.getItem(planKey) ?? "null") as {
          plan: DemoPlan;
          ack: ReturnType<typeof envelope>;
        } | null;
        if (
          saved &&
          (saved.plan.version > plan.version ||
            (saved.plan.version === plan.version &&
              JSON.stringify(saved.plan) !== JSON.stringify(plan)))
        )
          return;
        const ack =
          saved?.plan.commandId === plan.commandId
            ? saved.ack
            : envelope("PLAN_ACK", this.session, {
                commandId: plan.commandId,
                planId: plan.planId,
                planVersion: plan.version,
                bindingEpoch: 1,
                result: "APPLIED",
                reasonCode: null,
              });
        localStorage.setItem(planKey, JSON.stringify({ plan, ack }));
        this.plan = plan;
        onPlan(plan);
        client.publish(topicFor(deviceId, "ack"), JSON.stringify(ack), {
          qos: 1,
        });
      } catch {
        this.plan = null;
        this.ready = false;
        onStatus(false, "无法保存计划，已停止演示调度");
      }
    });
    client.on("error", () => {
      if (this.client !== client) return;
      this.ready = false;
      onStatus(false, "设备连接失败：检查 EMQX 和设备令牌");
    });
    client.on("close", () => {
      if (this.client !== client) return;
      this.ready = false;
      onStatus(false, "设备未连接");
    });
  }

  async confirm(selected: number, open: boolean) {
    const plan = this.plan;
    const client = this.client;
    if (
      !plan ||
      !client?.connected ||
      this.sending ||
      !canConfirm(plan, Date.now(), this.ready, selected, open)
    )
      throw new Error("只能在有效时段内确认已打开的目标仓");
    this.sending = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const key = `medbox:demo:event:${plan.task.taskId}`;
      let event = localStorage.getItem(key);
      if (!event) {
        const eventSeq = Number(localStorage.getItem(seqKey) ?? "0") + 1;
        if (!Number.isSafeInteger(eventSeq) || eventSeq < 1)
          throw new Error("设备序号无效");
        localStorage.setItem(seqKey, String(eventSeq));
        event = JSON.stringify({
          ...envelope("INTAKE_CONFIRMED", this.session, {
            bindingEpoch: 1,
            planId: plan.planId,
            planVersion: plan.version,
            taskId: plan.task.taskId,
            slot: selected,
            quantity: plan.task.quantity,
            unit: plan.task.unit,
            source: "DEVICE_SELF",
          }),
          eventSeq,
        });
        localStorage.setItem(key, event);
      }
      await Promise.race([
        client.publishAsync(topicFor(deviceId, "intake"), event, { qos: 1 }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("未收到 Broker 确认；有效时段内可重试")),
            4000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timeout);
      this.sending = false;
    }
  }

  close() {
    const client = this.client;
    this.client = null;
    this.ready = false;
    client?.end(true);
  }
}

export interface DemoRecord {
  planId: string;
  slot: number;
  scheduledAt: string;
  status: "QUEUED" | "EXPIRED" | "APPLIED" | "INTAKE_CONFIRMED";
  confirmedAt: string | null;
  receivedAt: string | null;
}

async function admin<T>(
  token: string,
  path: string,
  body?: object,
): Promise<T> {
  const reply = await fetch(`/api/v1/demo/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!reply.ok)
    throw new Error(
      reply.status === 401
        ? "操作员令牌无效"
        : `演示接口未成功（${reply.status}）`,
    );
  return reply.json() as Promise<T>;
}

export const publishDemo = (token: string, slot: number, reviewed: boolean) =>
  admin<{ planId: string }>(token, "plans", { slot, reviewed });
export const queryDemo = (token: string) =>
  admin<DemoRecord[]>(token, "records");
