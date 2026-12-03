import {
  DEVICE_FIRMWARE_VERSION,
  createMessageId,
  formatDecimalGrams,
  type DeviceOperatingState,
  type DeviceStatusData,
  type GuardianMessageData,
  type IntakeConfirmedData,
  type MissedDoseEventData,
  type MissedDoseReason,
  type PlanAckData,
  type PlanCommandData,
  type PlanProgressSyncData,
  type RemindCommandData,
  type ServerToDeviceMessage,
  type SlotInventoryItem,
  type SlotTelemetryData,
  type TaskCompletionStatus,
  type TelemetryTrigger,
  type WsMessage,
} from "../protocol/websocket.ts";
import {
  findActionableTaskForSlot,
  getUnreadGuardianMessages,
  medicineCatalog,
  medicineKinds,
  slotIds,
  slotWeightGrams,
  type ActiveMedicationPlan,
  type ActivePlanTask,
  type DemoState,
  type MedicineKind,
  type SlotId,
} from "./model.ts";

export function formatUtcToLocalTimeLabel(
  isoUtc: string,
  timezone: string,
): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return "--:--";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

export type PlanValidationResult =
  | {
      ok: true;
      plan: ActiveMedicationPlan | null;
      ack: PlanAckData;
      notice: string;
    }
  | {
      ok: false;
      ack: PlanAckData;
      notice: string;
    };

function isPositiveDecimal(value: string): boolean {
  if (!/^\d+(\.\d+)?$/.test(value)) return false;
  return Number.parseFloat(value) > 0;
}

function isValidSlot(slot: number): slot is SlotId {
  return Number.isInteger(slot) && slot >= 1 && slot <= 6;
}

function isValidMedicineKind(kind: string): kind is MedicineKind {
  return (medicineKinds as readonly string[]).includes(kind);
}

/**
 * 校验服务端下发的 PLAN_COMMAND，并转换为本地活跃计划与 PLAN_ACK 回执。
 */
export function applyServerPlanCommand(
  state: DemoState,
  command: WsMessage<"PLAN_COMMAND", PlanCommandData>,
  nowIso: string = new Date().toISOString(),
): PlanValidationResult {
  const { data } = command;
  const baseAck = {
    commandId: command.messageId,
    bindingEpoch: data.bindingEpoch,
    planId: data.planId,
    planVersion: data.planVersion,
  };

  if (state.clockTrusted === false) {
    return {
      ok: false,
      ack: { ...baseAck, result: "REJECTED", reasonCode: "CLOCK_UNTRUSTED" },
      notice: "本地时钟不可信，已拒绝应用新用药计划",
    };
  }

  if (command.expiresAt && Date.parse(nowIso) > Date.parse(command.expiresAt)) {
    return {
      ok: false,
      ack: { ...baseAck, result: "REJECTED", reasonCode: "EXPIRED" },
      notice: `用药计划 v${data.planVersion} 指令已过期，已拒绝`,
    };
  }

  const currentPlan = state.activePlan;
  if (
    currentPlan &&
    currentPlan.source === "backend" &&
    (currentPlan.bindingEpoch ?? 1) === data.bindingEpoch &&
    data.planVersion <= currentPlan.planVersion
  ) {
    return {
      ok: false,
      ack: { ...baseAck, result: "REJECTED", reasonCode: "STALE_VERSION" },
      notice: `收到旧版本计划 v${data.planVersion}（当前 v${currentPlan.planVersion}），已忽略`,
    };
  }

  const effectiveMs = Date.parse(data.effectiveAt);
  const validUntilMs = Date.parse(data.validUntil);
  if (
    Number.isNaN(effectiveMs) ||
    Number.isNaN(validUntilMs) ||
    validUntilMs <= effectiveMs
  ) {
    return {
      ok: false,
      ack: { ...baseAck, result: "REJECTED", reasonCode: "INVALID_TASK" },
      notice: `用药计划 v${data.planVersion} 生效时间区间无效，已拒绝`,
    };
  }

  if (data.action === "PAUSE" || data.action === "CANCEL") {
    const plan: ActiveMedicationPlan | null =
      data.action === "CANCEL"
        ? null
        : {
            planId: data.planId,
            planVersion: data.planVersion,
            status: "PAUSED",
            source: "backend",
            title: data.title,
            bindingEpoch: data.bindingEpoch,
            effectiveAt: data.effectiveAt,
            validUntil: data.validUntil,
            timezone: data.timezone,
            changeSummary: data.changeSummary ?? null,
            tasks: [],
          };
    return {
      ok: true,
      plan,
      ack: { ...baseAck, result: "APPLIED", reasonCode: null },
      notice:
        data.action === "CANCEL"
          ? `用药计划 v${data.planVersion} 已取消`
          : `用药计划 v${data.planVersion} 已暂停`,
    };
  }

  const convertedTasks: ActivePlanTask[] = [];
  for (const task of data.tasks) {
    const schedMs = Date.parse(task.scheduledAt);
    const endMs = Date.parse(task.windowEnd);
    if (
      !task.taskId ||
      !isValidSlot(task.slot) ||
      !isValidMedicineKind(task.medicineKind) ||
      !isPositiveDecimal(task.quantity) ||
      !task.unit.trim() ||
      Number.isNaN(schedMs) ||
      Number.isNaN(endMs) ||
      endMs < schedMs ||
      schedMs < effectiveMs ||
      endMs > validUntilMs
    ) {
      return {
        ok: false,
        ack: { ...baseAck, result: "REJECTED", reasonCode: "INVALID_TASK" },
        notice: `用药计划 v${data.planVersion} 包含非法任务参数，已拒绝`,
      };
    }

    // 若同 taskId 在旧版本中已经完成，则保留历史状态避免重复提醒或重复开仓。
    const previous = currentPlan?.tasks.find((t) => t.taskId === task.taskId);
    const keepDoneState =
      previous &&
      (previous.state === "TAKEN" ||
        previous.state === "TAKEN_LATE" ||
        previous.state === "PARTIAL" ||
        previous.state === "SKIPPED");

    convertedTasks.push({
      taskId: task.taskId,
      slot: task.slot,
      medicineKind: task.medicineKind,
      timeLabel: formatUtcToLocalTimeLabel(task.scheduledAt, data.timezone),
      scheduledAt: task.scheduledAt,
      windowEnd: task.windowEnd,
      quantity: task.quantity,
      unit: task.unit,
      instructions: task.instructions ?? null,
      state: keepDoneState ? previous.state : "PENDING",
      remindedCount: keepDoneState ? previous.remindedCount : 0,
      lidOpenedDuringWindow: keepDoneState
        ? previous.lidOpenedDuringWindow
        : false,
      updatedAt: nowIso,
    });
  }

  const plan: ActiveMedicationPlan = {
    planId: data.planId,
    planVersion: data.planVersion,
    status: "ACTIVE",
    source: "backend",
    title: data.title,
    bindingEpoch: data.bindingEpoch,
    effectiveAt: data.effectiveAt,
    validUntil: data.validUntil,
    timezone: data.timezone,
    changeSummary: data.changeSummary ?? null,
    tasks: convertedTasks,
  };

  const changePrefix =
    data.changeType === "UPDATED"
      ? `计划已变更至 v${data.planVersion}`
      : data.changeType === "RESUMED"
        ? `计划已恢复 v${data.planVersion}`
        : `已同步用药计划 v${data.planVersion}`;
  const detail = data.changeSummary
    ? `：${data.changeSummary}`
    : `（${convertedTasks.length}项）`;

  return {
    ok: true,
    plan,
    ack: { ...baseAck, result: "APPLIED", reasonCode: null },
    notice: `${changePrefix}${detail}`,
  };
}

export function buildSlotTelemetryData(
  state: DemoState,
  trigger: TelemetryTrigger,
  onlySlots?: readonly SlotId[],
  nowIso: string = new Date().toISOString(),
): SlotTelemetryData {
  const targetSlots = onlySlots && onlySlots.length > 0 ? onlySlots : slotIds;
  const items: SlotInventoryItem[] = targetSlots.map((slotId) => {
    const slot = state.slots[slotId];
    return {
      slot: slotId,
      lidOpen: slot.open,
      medicineKind: slot.medicine,
      pillCount: slot.pills.length,
      weightGrams: formatDecimalGrams(slotWeightGrams(slot)),
      weightUnit: "g",
      sensorStatus: slot.sensorStatus ?? "OK",
      updatedAt: slot.updatedAt ?? nowIso,
    };
  });

  return {
    bindingEpoch: state.bindingEpoch ?? 1,
    trigger,
    isFullSnapshot: !onlySlots || onlySlots.length === slotIds.length,
    slots: items,
  };
}

export function deriveOperatingState(
  state: DemoState,
  refillPanelOpen = false,
): DeviceOperatingState {
  if ((state.activeFaults?.length ?? 0) > 0 || state.clockTrusted === false) {
    return "FAULT";
  }
  if (state.localPaused) return "LOCAL_PAUSED";
  if (refillPanelOpen) return "REFILLING";
  if (state.activeReminder) return "REMINDING";
  return "IDLE";
}

export function buildDeviceStatusData(
  state: DemoState,
  options: {
    soundEnabled: boolean;
    refillPanelOpen?: boolean;
    nowIso?: string;
  },
): DeviceStatusData {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const openSlots = slotIds.filter((slot) => state.slots[slot].open);
  return {
    bindingEpoch: state.bindingEpoch ?? 1,
    online: state.connectionStatus === "connected",
    operatingState: deriveOperatingState(state, options.refillPanelOpen),
    appliedPlanId: state.activePlan?.planId ?? null,
    appliedPlanVersion: state.activePlan?.planVersion ?? null,
    selectedSlot: state.selected,
    openSlots,
    soundEnabled: options.soundEnabled,
    batteryPercent: state.batteryPercent ?? 92,
    charging: state.charging ?? true,
    clockTrusted: state.clockTrusted ?? true,
    deviceTime: nowIso,
    unreadMessageCount: getUnreadGuardianMessages(state).length,
    activeFaults: [...(state.activeFaults ?? [])],
    firmwareVersion: DEVICE_FIRMWARE_VERSION,
  };
}

export function buildPlanProgressSyncData(
  state: DemoState,
  nowIso: string = new Date().toISOString(),
): PlanProgressSyncData | null {
  const plan = state.activePlan;
  if (!plan) return null;
  return {
    bindingEpoch: plan.bindingEpoch ?? state.bindingEpoch ?? 1,
    planId: plan.planId,
    planVersion: plan.planVersion,
    planStatus: state.localPaused ? "LOCAL_PAUSED" : plan.status,
    tasks: plan.tasks.map((task) => ({
      taskId: task.taskId,
      slot: task.slot,
      state: task.state ?? "PENDING",
      updatedAt: task.updatedAt ?? nowIso,
    })),
  };
}

export type ConfirmEvaluation =
  | {
      kind: "INTAKE_CONFIRMED";
      intake: IntakeConfirmedData;
      notice: string;
    }
  | {
      kind: "REJECT_NO_PILL_TAKEN";
      notice: string;
    }
  | {
      kind: "LOCAL_ONLY";
    };

/**
 * 评估按下盒端「确认」键的业务语义：
 * - 仅在当前仓打开且关联待服/提醒任务时生成 INTAKE_CONFIRMED；
 * - 若开盖后未取出任何药粒，拒绝误确认；
 * - 无关联任务时仅走本地演示合盖，不上报服药确认。
 */
export function evaluateConfirmKey(
  state: DemoState,
  nowIso: string = new Date().toISOString(),
): ConfirmEvaluation {
  const slotId = state.selected;
  const slot = state.slots[slotId];
  if (!slot.open) return { kind: "LOCAL_ONLY" };

  const task = findActionableTaskForSlot(state, slotId);
  const plan = state.activePlan;
  if (!task || !plan) return { kind: "LOCAL_ONLY" };

  const baseline = slot.openedPillCount ?? slot.pills.length;
  const taken = Math.max(0, baseline - slot.pills.length);
  if (taken === 0) {
    return {
      kind: "REJECT_NO_PILL_TAKEN",
      notice: `请先从${slotId}号仓取出药物，再按确认键完成服药`,
    };
  }

  const planned = Number.parseFloat(task.quantity);
  const isLate =
    task.windowEnd !== undefined &&
    Date.parse(nowIso) > Date.parse(task.windowEnd);
  const status: TaskCompletionStatus =
    Number.isFinite(planned) && taken !== planned
      ? "PARTIAL"
      : isLate
        ? "TAKEN_LATE"
        : "TAKEN";

  const medKind = slot.medicine ?? task.medicineKind;
  const unitWeight = medKind ? medicineCatalog[medKind].weightGrams : null;
  const weightDeltaGrams =
    unitWeight !== null
      ? `-${formatDecimalGrams((Math.round(unitWeight * 10) * taken) / 10)}`
      : null;

  const intake: IntakeConfirmedData = {
    bindingEpoch: plan.bindingEpoch ?? state.bindingEpoch ?? 1,
    planId: plan.planId,
    planVersion: plan.planVersion,
    taskId: task.taskId,
    slot: slotId,
    status,
    plannedQuantity: task.quantity,
    actualQuantity: String(taken),
    unit: task.unit,
    weightDeltaGrams,
    confirmedAt: nowIso,
    source: "DEVICE_SELF",
  };

  const notice =
    status === "PARTIAL"
      ? `已确认${slotId}号仓实取 ${taken}${task.unit}（计划 ${task.quantity}${task.unit}，待服务端复核）`
      : `已确认${slotId}号仓服药 ${taken}${task.unit}，已上报服务端`;

  return { kind: "INTAKE_CONFIRMED", intake, notice };
}

/**
 * 扫描本地已生效计划中已超服药窗口且未确认的任务，生成漏药事件载荷。
 */
export function evaluateMissedTasks(
  state: DemoState,
  nowIso: string = new Date().toISOString(),
): MissedDoseEventData[] {
  const plan = state.activePlan;
  if (
    !plan ||
    plan.source !== "backend" ||
    plan.status !== "ACTIVE" ||
    state.localPaused ||
    state.clockTrusted === false
  ) {
    return [];
  }

  const nowMs = Date.parse(nowIso);
  const events: MissedDoseEventData[] = [];
  for (const task of plan.tasks) {
    if (task.state !== "PENDING" && task.state !== "REMINDING") continue;
    if (!task.windowEnd || !task.scheduledAt) continue;
    if (nowMs < Date.parse(task.windowEnd)) continue;

    const slot = state.slots[task.slot];
    const opened = Boolean(task.lidOpenedDuringWindow);
    const reason: MissedDoseReason = opened
      ? "OPENED_WITHOUT_CONFIRM"
      : (task.remindedCount ?? 0) > 0
        ? "WEIGHT_UNCHANGED"
        : "WINDOW_EXPIRED_NO_OPEN";

    events.push({
      bindingEpoch: plan.bindingEpoch ?? state.bindingEpoch ?? 1,
      planId: plan.planId,
      planVersion: plan.planVersion,
      taskId: task.taskId,
      slot: task.slot,
      medicineKind: task.medicineKind ?? slot.medicine ?? "tablet",
      plannedQuantity: task.quantity,
      unit: task.unit,
      scheduledAt: task.scheduledAt,
      windowEnd: task.windowEnd,
      detectedAt: nowIso,
      remindedCount: task.remindedCount ?? 0,
      lidOpenedDuringWindow: opened,
      reason,
      slotRemainingCount: slot.pills.length,
      slotWeightGrams: formatDecimalGrams(slotWeightGrams(slot)),
    });
  }
  return events;
}

// ── 本地联调模拟下行消息构造器 ───────────────────────────────

export function createSimulatedPlanCommand(params: {
  deviceId: string;
  bindingEpoch: number;
  planVersion: number;
  previousVersion: number | null;
  variant: "initial" | "updated" | "paused";
  now?: Date;
}): WsMessage<"PLAN_COMMAND", PlanCommandData> {
  const now = params.now ?? new Date();
  const occurredAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 10 * 60_000).toISOString();
  const effectiveAt = new Date(now.getTime() - 60 * 60_000).toISOString();
  const validUntil = new Date(now.getTime() + 24 * 60 * 60_000).toISOString();
  const slot2Sched = new Date(now.getTime() + 2 * 60_000).toISOString();
  const slot2End = new Date(now.getTime() + 32 * 60_000).toISOString();
  const slot1Sched = new Date(now.getTime() + 3 * 60 * 60_000).toISOString();
  const slot1End = new Date(now.getTime() + 3.5 * 60 * 60_000).toISOString();

  if (params.variant === "paused") {
    return {
      schemaVersion: "1.0",
      type: "PLAN_COMMAND",
      messageId: createMessageId(),
      deviceId: params.deviceId,
      occurredAt,
      connectionId: null,
      expiresAt,
      data: {
        bindingEpoch: params.bindingEpoch,
        planId: "plan-srv-001",
        planVersion: params.planVersion,
        previousVersion: params.previousVersion,
        action: "PAUSE",
        changeType: "PAUSED",
        changeSummary: "监护人临时暂停今日用药计划",
        title: "每日降压控糖计划",
        effectiveAt,
        validUntil,
        timezone: "Asia/Shanghai",
        tasks: [],
      },
    };
  }

  const isUpdated = params.variant === "updated";
  return {
    schemaVersion: "1.0",
    type: "PLAN_COMMAND",
    messageId: createMessageId(),
    deviceId: params.deviceId,
    occurredAt,
    connectionId: null,
    expiresAt,
    data: {
      bindingEpoch: params.bindingEpoch,
      planId: "plan-srv-001",
      planVersion: params.planVersion,
      previousVersion: params.previousVersion,
      action: "REPLACE",
      changeType: isUpdated ? "UPDATED" : "INITIAL_SYNC",
      changeSummary: isUpdated
        ? "2号仓本轮剂量调整为 1 片，新增 3号仓晚间任务"
        : "首次同步已核对用药计划",
      title: "每日降压控糖计划",
      effectiveAt,
      validUntil,
      timezone: "Asia/Shanghai",
      tasks: [
        {
          taskId: "task-slot2-now",
          slot: 2,
          medicineKind: "tablet",
          scheduledAt: slot2Sched,
          windowEnd: slot2End,
          quantity: isUpdated ? "1" : "2",
          unit: "片",
          instructions: "温水送服",
        },
        {
          taskId: "task-slot1-next",
          slot: 1,
          medicineKind: "capsule",
          scheduledAt: slot1Sched,
          windowEnd: slot1End,
          quantity: "1",
          unit: "粒",
          instructions: "饭后服用",
        },
        ...(isUpdated
          ? [
              {
                taskId: "task-slot3-evening",
                slot: 3 as SlotId,
                medicineKind: "oval" as MedicineKind,
                scheduledAt: new Date(
                  now.getTime() + 6 * 60 * 60_000,
                ).toISOString(),
                windowEnd: new Date(
                  now.getTime() + 6.5 * 60 * 60_000,
                ).toISOString(),
                quantity: "1",
                unit: "片",
                instructions: "睡前服用",
              },
            ]
          : []),
      ],
    },
  };
}

export function createSimulatedRemindCommand(params: {
  deviceId: string;
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  task: ActivePlanTask;
  repeatIndex?: number;
  trigger?: RemindCommandData["trigger"];
  now?: Date;
}): WsMessage<"REMIND_COMMAND", RemindCommandData> {
  const now = params.now ?? new Date();
  const occurredAt = now.toISOString();
  const windowEnd =
    params.task.windowEnd ?? new Date(now.getTime() + 30 * 60_000).toISOString();
  return {
    schemaVersion: "1.0",
    type: "REMIND_COMMAND",
    messageId: createMessageId(),
    deviceId: params.deviceId,
    occurredAt,
    connectionId: null,
    expiresAt: windowEnd,
    data: {
      bindingEpoch: params.bindingEpoch,
      planId: params.planId,
      planVersion: params.planVersion,
      taskId: params.task.taskId,
      slot: params.task.slot,
      trigger: params.trigger ?? "SCHEDULED",
      scheduledAt: params.task.scheduledAt ?? occurredAt,
      windowEnd,
      repeatIndex: params.repeatIndex ?? (params.task.remindedCount ?? 0) + 1,
      autoOpenLid: true,
      playSound: true,
    },
  };
}

export function createSimulatedGuardianMessage(params: {
  deviceId: string;
  bindingEpoch: number;
  textContent: string;
  senderName?: string;
  priority?: GuardianMessageData["priority"];
  relatedTaskId?: string | null;
  now?: Date;
}): ServerToDeviceMessage {
  const now = params.now ?? new Date();
  const occurredAt = now.toISOString();
  return {
    schemaVersion: "1.0",
    type: "GUARDIAN_MESSAGE",
    messageId: createMessageId(),
    deviceId: params.deviceId,
    occurredAt,
    connectionId: null,
    data: {
      bindingEpoch: params.bindingEpoch,
      guardianMessageId: `gm-${createMessageId().slice(0, 8)}`,
      senderId: "11111111-2222-4333-8444-555555555555",
      senderName: params.senderName ?? "女儿 · 林女士",
      kind: "TEXT",
      textContent: params.textContent,
      audioUrl: null,
      audioDurationSec: null,
      priority: params.priority ?? "NORMAL",
      requireAck: true,
      relatedTaskId: params.relatedTaskId ?? null,
      createdAt: occurredAt,
      displayUntil: new Date(now.getTime() + 8 * 60 * 60_000).toISOString(),
    },
  };
}
