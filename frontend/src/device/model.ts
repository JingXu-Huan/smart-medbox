import type {
  DeviceFaultItem,
  GuardianMessageData,
  PlanTaskState,
  RemindTrigger,
  TaskCompletionStatus,
} from "../protocol/websocket";
import type { WsConnectionStatus } from "../services/deviceWebSocket";

export const slotIds = [1, 2, 3, 4, 5, 6] as const;
export type SlotId = (typeof slotIds)[number];
export type DeviceKey = "up" | "down" | "confirm" | "back";

export const medicineKinds = [
  "tablet",
  "capsule",
  "oval",
  "softgel",
  "triangle",
  "pinkTablet",
] as const;
export type MedicineKind = (typeof medicineKinds)[number];

export interface MedicineInfo {
  kind: MedicineKind;
  name: string;
  shortLabel: string;
  defaultUnit: string;
  weightGrams: number;
}

export const medicineCatalog: Record<MedicineKind, MedicineInfo> = {
  tablet: {
    kind: "tablet",
    name: "白色药片",
    shortLabel: "药片 0.5g",
    defaultUnit: "片",
    weightGrams: 0.5,
  },
  capsule: {
    kind: "capsule",
    name: "双色胶囊",
    shortLabel: "胶囊 0.8g",
    defaultUnit: "粒",
    weightGrams: 0.8,
  },
  oval: {
    kind: "oval",
    name: "绿色包衣片",
    shortLabel: "包衣片 0.3g",
    defaultUnit: "片",
    weightGrams: 0.3,
  },
  softgel: {
    kind: "softgel",
    name: "琥珀软胶囊",
    shortLabel: "软胶囊 1.0g",
    defaultUnit: "粒",
    weightGrams: 1.0,
  },
  triangle: {
    kind: "triangle",
    name: "蓝灰缓释片",
    shortLabel: "缓释片 0.6g",
    defaultUnit: "片",
    weightGrams: 0.6,
  },
  pinkTablet: {
    kind: "pinkTablet",
    name: "粉色糖衣片",
    shortLabel: "糖衣片 0.4g",
    defaultUnit: "片",
    weightGrams: 0.4,
  },
};

export const MAX_SLOT_PILLS = 6;

export interface SlotState {
  open: boolean;
  confirmed: boolean;
  medicine: MedicineKind | null;
  pills: readonly MedicineKind[];
  /** 开盖瞬间记录的仓内粒数，用于按「确认」键时计算本次净取出量。 */
  openedPillCount?: number | null;
  sensorStatus?: "OK" | "CALIBRATING" | "FAULT";
  updatedAt?: string;
}

export interface ActivePlanTask {
  taskId: string;
  slot: SlotId;
  timeLabel: string;
  quantity: string;
  unit: string;
  medicineKind?: MedicineKind;
  scheduledAt?: string;
  windowEnd?: string;
  instructions?: string | null;
  state?: PlanTaskState;
  remindedCount?: number;
  lidOpenedDuringWindow?: boolean;
  updatedAt?: string;
}

export interface ActiveMedicationPlan {
  planId: string;
  planVersion: number;
  status: "ACTIVE" | "PAUSED";
  source: "demo" | "backend";
  title: string;
  bindingEpoch?: number;
  effectiveAt?: string;
  validUntil?: string;
  timezone?: string;
  changeSummary?: string | null;
  tasks: readonly ActivePlanTask[];
}

export interface ActiveReminderState {
  planId: string;
  planVersion: number;
  taskId: string;
  slot: SlotId;
  trigger: RemindTrigger;
  scheduledAt: string;
  windowEnd: string;
  repeatIndex: number;
  startedAt: string;
}

export interface GuardianMessageRecord extends GuardianMessageData {
  read: boolean;
  deliveredAt: string;
  readAt: string | null;
}

export interface DemoState {
  selected: SlotId;
  slots: Record<SlotId, SlotState>;
  holding: MedicineKind | null;
  activePlan: ActiveMedicationPlan | null;
  notice: string;
  deviceId?: string;
  bindingEpoch?: number;
  connectionStatus?: WsConnectionStatus;
  activeReminder?: ActiveReminderState | null;
  guardianMessages?: readonly GuardianMessageRecord[];
  batteryPercent?: number;
  charging?: boolean;
  clockTrusted?: boolean;
  localPaused?: boolean;
  activeFaults?: readonly DeviceFaultItem[];
}

export type DemoAction =
  | { type: "select"; slot: SlotId }
  | { type: "toggle"; slot: SlotId }
  | { type: "key"; key: DeviceKey }
  | { type: "pick"; medicine: MedicineKind }
  | { type: "drop" }
  | { type: "place"; slot: SlotId; medicine?: MedicineKind }
  | { type: "take"; slot: SlotId; index?: number }
  | {
      type: "configureSlot";
      slot: SlotId;
      medicine: MedicineKind | null;
      count: number;
    }
  | { type: "applyPlan"; plan: ActiveMedicationPlan | null; notice?: string }
  | {
      type: "setConnection";
      status: WsConnectionStatus;
      deviceId?: string;
      bindingEpoch?: number;
    }
  | {
      type: "receiveReminder";
      reminder: ActiveReminderState;
      autoOpenLid?: boolean;
    }
  | { type: "dismissReminder" }
  | {
      type: "receiveGuardianMessage";
      message: GuardianMessageData;
      deliveredAt: string;
    }
  | {
      type: "markGuardianMessageRead";
      guardianMessageId: string;
      readAt: string;
    }
  | {
      type: "completeTaskConfirm";
      slot: SlotId;
      taskId: string;
      status: TaskCompletionStatus;
      confirmedAt: string;
      notice: string;
    }
  | { type: "rejectConfirm"; notice: string }
  | { type: "markTaskMissed"; taskId: string; detectedAt: string }
  | { type: "setLocalPaused"; paused: boolean }
  | {
      type: "setDiagnostics";
      batteryPercent?: number;
      charging?: boolean;
      clockTrusted?: boolean;
      faults?: readonly DeviceFaultItem[];
    };

export const defaultActivePlan: ActiveMedicationPlan = {
  planId: "plan-demo-01",
  planVersion: 3,
  status: "ACTIVE",
  source: "demo",
  title: "每日用药计划",
  bindingEpoch: 1,
  timezone: "Asia/Shanghai",
  tasks: [
    {
      taskId: "t1",
      slot: 1,
      timeLabel: "08:00",
      quantity: "1",
      unit: "粒",
      medicineKind: "capsule",
      state: "PENDING",
    },
    {
      taskId: "t2",
      slot: 2,
      timeLabel: "14:30",
      quantity: "2",
      unit: "片",
      medicineKind: "tablet",
      state: "PENDING",
    },
    {
      taskId: "t3",
      slot: 2,
      timeLabel: "20:00",
      quantity: "2",
      unit: "片",
      medicineKind: "tablet",
      state: "PENDING",
    },
  ],
};

export const initialState: DemoState = {
  selected: 2,
  slots: {
    1: {
      open: false,
      confirmed: false,
      medicine: "capsule",
      pills: ["capsule"],
    },
    2: {
      open: false,
      confirmed: false,
      medicine: "tablet",
      pills: ["tablet", "tablet"],
    },
    3: { open: false, confirmed: false, medicine: null, pills: [] },
    4: { open: false, confirmed: false, medicine: null, pills: [] },
    5: { open: false, confirmed: false, medicine: null, pills: [] },
    6: { open: false, confirmed: false, medicine: null, pills: [] },
  },
  holding: null,
  activePlan: defaultActivePlan,
  notice: "点击仓盖开合，点击屏幕配药或从右侧托盘取药",
  deviceId: "demo-box-01",
  bindingEpoch: 1,
  connectionStatus: "disconnected",
  activeReminder: null,
  guardianMessages: [],
  batteryPercent: 92,
  charging: true,
  clockTrusted: true,
  localPaused: false,
  activeFaults: [],
};

export function findActionableTaskForSlot(
  state: DemoState,
  slotId: SlotId,
): ActivePlanTask | null {
  const plan = state.activePlan;
  if (!plan || plan.status !== "ACTIVE") return null;

  if (state.activeReminder && state.activeReminder.slot === slotId) {
    const matched = plan.tasks.find(
      (task) => task.taskId === state.activeReminder?.taskId,
    );
    if (
      matched &&
      (matched.state === undefined ||
        matched.state === "PENDING" ||
        matched.state === "REMINDING")
    ) {
      return matched;
    }
  }

  if (plan.source !== "backend") return null;

  return (
    plan.tasks.find(
      (task) =>
        task.slot === slotId &&
        (task.state === "REMINDING" ||
          task.state === "PENDING" ||
          task.state === undefined),
    ) ?? null
  );
}

export function getUnreadGuardianMessages(
  state: DemoState,
): readonly GuardianMessageRecord[] {
  return (state.guardianMessages ?? []).filter((item) => !item.read);
}

export function summarizeActivePlan(plan: ActiveMedicationPlan | null): {
  badge: string;
  summary: string;
  active: boolean;
} {
  if (!plan) {
    return { badge: "无计划", summary: "等待后端下发用药计划", active: false };
  }
  const versionTag = `v${plan.planVersion}`;
  if (plan.status === "PAUSED") {
    return {
      badge: `暂停 ${versionTag}`,
      summary: `${plan.title} 已暂停`,
      active: false,
    };
  }
  if (plan.tasks.length === 0) {
    return {
      badge: `计划 ${versionTag}`,
      summary: `${plan.title} · 暂无待服任务`,
      active: false,
    };
  }
  const visible = plan.tasks
    .slice(0, 3)
    .map((t) => `${t.timeLabel} ${t.slot}仓×${t.quantity}${t.unit}`);
  const suffix =
    plan.tasks.length > 3 ? ` +${plan.tasks.length - 3}项` : "";
  return {
    badge: `计划 ${versionTag}`,
    summary: `${visible.join("  ·  ")}${suffix}`,
    active: true,
  };
}

export function slotWeightGrams(slot: SlotState): number {
  const tenths = slot.pills.reduce(
    (sum, kind) => sum + Math.round(medicineCatalog[kind].weightGrams * 10),
    0,
  );
  return tenths / 10;
}

export function formatWeight(grams: number): string {
  return `${grams.toFixed(1)} g`;
}

export function describeSlot(state: DemoState) {
  const slot = state.slots[state.selected];
  const weight = formatWeight(slotWeightGrams(slot));
  const content = slot.medicine
    ? `，${medicineCatalog[slot.medicine].name}${slot.pills.length}粒（${weight}）`
    : `，未装药（${weight}）`;
  return `${state.selected}号药仓，${slot.open ? "已打开" : "已合盖"}${content}${slot.confirmed ? "，已确认" : ""}`;
}

/** 设备发出的提示音类别。 */
export type FeedbackCue =
  | "key"
  | "lidOpen"
  | "lidClose"
  | "confirm"
  | "reject"
  | "pick"
  | "place"
  | "take"
  | "remind"
  | "message";

/** 根据动作前后的状态推导设备应发出的提示音，顺序即播放顺序。 */
export function feedbackCues(
  state: DemoState,
  action: DemoAction,
): FeedbackCue[] {
  if (
    action.type === "select" ||
    action.type === "applyPlan" ||
    action.type === "setConnection" ||
    action.type === "dismissReminder" ||
    action.type === "markGuardianMessageRead" ||
    action.type === "markTaskMissed" ||
    action.type === "setLocalPaused" ||
    action.type === "setDiagnostics"
  ) {
    return [];
  }
  if (action.type === "receiveReminder") {
    return action.autoOpenLid ? ["lidOpen", "remind"] : ["remind"];
  }
  if (action.type === "receiveGuardianMessage") {
    return ["message"];
  }
  if (action.type === "completeTaskConfirm") {
    return ["key", "lidClose", "confirm"];
  }
  if (action.type === "rejectConfirm") {
    return ["key", "reject"];
  }
  const next = demoReducer(state, action);
  if (action.type === "pick") return ["pick"];
  if (action.type === "drop") return state.holding !== null ? ["pick"] : [];
  if (action.type === "place") {
    const medicine = action.medicine ?? state.holding;
    if (!medicine) return [];
    return next.slots[action.slot].pills.length >
      state.slots[action.slot].pills.length
      ? ["place"]
      : ["reject"];
  }
  if (action.type === "take") {
    return next.slots[action.slot].pills.length <
      state.slots[action.slot].pills.length
      ? ["take"]
      : ["reject"];
  }
  if (action.type === "configureSlot") {
    const before = state.slots[action.slot];
    const after = next.slots[action.slot];
    if (
      before.medicine === after.medicine &&
      before.pills.length === after.pills.length
    ) {
      return [];
    }
    if (after.pills.length < before.pills.length) return ["take"];
    if (after.pills.length > 0) return ["place"];
    return ["pick"];
  }
  const cues: FeedbackCue[] = action.type === "key" ? ["key"] : [];
  for (const slot of slotIds) {
    const before = state.slots[slot].open,
      after = next.slots[slot].open;
    if (before !== after) cues.push(after ? "lidOpen" : "lidClose");
  }
  if (action.type === "key" && action.key === "confirm") {
    const slot = state.selected;
    if (!state.slots[slot].confirmed && next.slots[slot].confirmed)
      cues.push("confirm");
    else if (
      (!state.slots[slot].open && !state.slots[slot].confirmed) ||
      (state.slots[slot].open && next.slots[slot].open)
    )
      cues.push("reject");
  }
  return cues;
}

function updatePlanTasks(
  plan: ActiveMedicationPlan | null,
  updater: (task: ActivePlanTask) => ActivePlanTask,
): ActiveMedicationPlan | null {
  if (!plan) return null;
  return {
    ...plan,
    tasks: plan.tasks.map(updater),
  };
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  if (action.type === "setConnection") {
    return {
      ...state,
      connectionStatus: action.status,
      deviceId: action.deviceId ?? state.deviceId,
      bindingEpoch: action.bindingEpoch ?? state.bindingEpoch,
    };
  }
  if (action.type === "applyPlan") {
    const plan = action.plan;
    const clearReminder =
      !plan ||
      plan.status !== "ACTIVE" ||
      (state.activeReminder !== null &&
        state.activeReminder !== undefined &&
        (state.activeReminder.planId !== plan.planId ||
          state.activeReminder.planVersion !== plan.planVersion));
    return {
      ...state,
      activePlan: plan,
      activeReminder: clearReminder ? null : state.activeReminder,
      notice:
        action.notice ??
        (plan
          ? plan.status === "PAUSED"
            ? `用药计划 v${plan.planVersion} 已暂停`
            : `已同步用药计划 v${plan.planVersion}（${plan.tasks.length}项）`
          : "当前无活跃用药计划"),
    };
  }
  if (action.type === "receiveReminder") {
    const { reminder, autoOpenLid } = action;
    const targetSlot = state.slots[reminder.slot];
    const shouldOpen = Boolean(autoOpenLid) && !targetSlot.open;
    const nextSlot: SlotState = shouldOpen
      ? {
          ...targetSlot,
          open: true,
          confirmed: false,
          openedPillCount: targetSlot.pills.length,
        }
      : targetSlot;
    const nextPlan = updatePlanTasks(state.activePlan, (task) =>
      task.taskId === reminder.taskId
        ? {
            ...task,
            state: "REMINDING",
            remindedCount: Math.max(
              (task.remindedCount ?? 0) + 1,
              reminder.repeatIndex,
            ),
            lidOpenedDuringWindow:
              Boolean(task.lidOpenedDuringWindow) || shouldOpen || targetSlot.open,
            updatedAt: reminder.startedAt,
          }
        : task,
    );
    return {
      ...state,
      selected: reminder.slot,
      activePlan: nextPlan,
      activeReminder: reminder,
      slots: shouldOpen
        ? { ...state.slots, [reminder.slot]: nextSlot }
        : state.slots,
      notice: `用药提醒：请取出${reminder.slot}号仓药物，并按确认键完成服药`,
    };
  }
  if (action.type === "dismissReminder") {
    return {
      ...state,
      activeReminder: null,
    };
  }
  if (action.type === "receiveGuardianMessage") {
    const existing = state.guardianMessages ?? [];
    if (
      existing.some(
        (m) => m.guardianMessageId === action.message.guardianMessageId,
      )
    ) {
      return state;
    }
    const record: GuardianMessageRecord = {
      ...action.message,
      read: false,
      deliveredAt: action.deliveredAt,
      readAt: null,
    };
    const preview =
      action.message.textContent?.slice(0, 26) ?? "收到一条语音留言";
    return {
      ...state,
      guardianMessages: [record, ...existing].slice(0, 20),
      notice: `监护人留言（${action.message.senderName}）：${preview}`,
    };
  }
  if (action.type === "markGuardianMessageRead") {
    const existing = state.guardianMessages ?? [];
    const nextMessages = existing.map((item) =>
      item.guardianMessageId === action.guardianMessageId
        ? { ...item, read: true, readAt: action.readAt }
        : item,
    );
    return {
      ...state,
      guardianMessages: nextMessages,
      notice: "已标记监护人留言为已读",
    };
  }
  if (action.type === "completeTaskConfirm") {
    const slot = state.slots[action.slot];
    const taskState: PlanTaskState =
      action.status === "SKIPPED_BY_USER" ? "SKIPPED" : action.status;
    const nextPlan = updatePlanTasks(state.activePlan, (task) =>
      task.taskId === action.taskId
        ? { ...task, state: taskState, updatedAt: action.confirmedAt }
        : task,
    );
    const clearReminder = state.activeReminder?.taskId === action.taskId;
    return {
      ...state,
      selected: action.slot,
      activePlan: nextPlan,
      activeReminder: clearReminder ? null : state.activeReminder,
      slots: {
        ...state.slots,
        [action.slot]: {
          ...slot,
          open: false,
          confirmed: true,
          openedPillCount: null,
          updatedAt: action.confirmedAt,
        },
      },
      notice: action.notice,
    };
  }
  if (action.type === "rejectConfirm") {
    return {
      ...state,
      notice: action.notice,
    };
  }
  if (action.type === "markTaskMissed") {
    const nextPlan = updatePlanTasks(state.activePlan, (task) =>
      task.taskId === action.taskId
        ? { ...task, state: "MISSED", updatedAt: action.detectedAt }
        : task,
    );
    const matched = state.activePlan?.tasks.find(
      (task) => task.taskId === action.taskId,
    );
    const clearReminder = state.activeReminder?.taskId === action.taskId;
    return {
      ...state,
      activePlan: nextPlan,
      activeReminder: clearReminder ? null : state.activeReminder,
      notice: matched
        ? `疑似漏药：${matched.slot}号仓 ${matched.timeLabel} 任务已超服药窗口`
        : "检测到漏药事件，已上报服务端",
    };
  }
  if (action.type === "setLocalPaused") {
    return {
      ...state,
      localPaused: action.paused,
      activeReminder: action.paused ? null : state.activeReminder,
      notice: action.paused
        ? "已启用盒端本地暂停，暂停自动提醒"
        : "已解除盒端本地暂停，恢复计划调度",
    };
  }
  if (action.type === "setDiagnostics") {
    return {
      ...state,
      batteryPercent: action.batteryPercent ?? state.batteryPercent,
      charging: action.charging ?? state.charging,
      clockTrusted: action.clockTrusted ?? state.clockTrusted,
      activeFaults: action.faults ?? state.activeFaults,
    };
  }
  if (action.type === "select")
    return { ...state, selected: action.slot, notice: "点击仓盖开合" };
  if (action.type === "pick") {
    if (state.holding === action.medicine) {
      return { ...state, holding: null, notice: "已放回托盘" };
    }
    const info = medicineCatalog[action.medicine];
    return {
      ...state,
      holding: action.medicine,
      notice: `已拾取${info.name}（${formatWeight(info.weightGrams)}），点击已打开的药仓放入`,
    };
  }
  if (action.type === "drop") {
    return state.holding === null
      ? state
      : { ...state, holding: null, notice: "已取消拾取" };
  }
  if (action.type === "place") {
    const medicine = action.medicine ?? state.holding;
    if (!medicine) return state;
    const slot = state.slots[action.slot];
    if (!slot.open) {
      return {
        ...state,
        selected: action.slot,
        notice: `请先打开${action.slot}号药仓，再放入药物`,
      };
    }
    if (slot.pills.length > 0 && slot.medicine && slot.medicine !== medicine) {
      return {
        ...state,
        selected: action.slot,
        notice: `${action.slot}号药仓已装${medicineCatalog[slot.medicine].name}，每仓仅限一种药物`,
      };
    }
    if (slot.pills.length >= MAX_SLOT_PILLS) {
      return {
        ...state,
        selected: action.slot,
        notice: `${action.slot}号药仓已放满（最多${MAX_SLOT_PILLS}粒）`,
      };
    }
    const nextSlot: SlotState = {
      ...slot,
      confirmed: false,
      medicine,
      pills: [...slot.pills, medicine],
    };
    const info = medicineCatalog[medicine];
    return {
      ...state,
      selected: action.slot,
      slots: { ...state.slots, [action.slot]: nextSlot },
      notice: `已放入${info.name}，${action.slot}号仓重 ${formatWeight(slotWeightGrams(nextSlot))}`,
    };
  }
  if (action.type === "take") {
    const slot = state.slots[action.slot];
    if (!slot.open) {
      return {
        ...state,
        selected: action.slot,
        notice: `请先打开${action.slot}号药仓`,
      };
    }
    if (slot.pills.length === 0) {
      return {
        ...state,
        selected: action.slot,
        notice: `${action.slot}号药仓当前无药`,
      };
    }
    const removeAt =
      action.index !== undefined &&
      action.index >= 0 &&
      action.index < slot.pills.length
        ? action.index
        : slot.pills.length - 1;
    const removed = slot.pills[removeAt];
    const nextSlot: SlotState = {
      ...slot,
      pills: slot.pills.filter((_, idx) => idx !== removeAt),
    };
    const info = medicineCatalog[removed];
    return {
      ...state,
      selected: action.slot,
      slots: { ...state.slots, [action.slot]: nextSlot },
      notice: `已取出${info.name}，${action.slot}号仓重 ${formatWeight(slotWeightGrams(nextSlot))}，按确认键完成服药`,
    };
  }
  if (action.type === "configureSlot") {
    const slot = state.slots[action.slot];
    if (action.medicine === null) {
      const nextSlot: SlotState = {
        ...slot,
        confirmed: false,
        medicine: null,
        pills: [],
        openedPillCount: slot.open ? 0 : null,
      };
      return {
        ...state,
        selected: action.slot,
        slots: { ...state.slots, [action.slot]: nextSlot },
        notice: `已清空${action.slot}号药仓（0.0 g）`,
      };
    }
    const count = Math.max(
      0,
      Math.min(MAX_SLOT_PILLS, Math.floor(action.count)),
    );
    const medicine = action.medicine;
    const pills = Array.from({ length: count }, () => medicine);
    const nextSlot: SlotState = {
      ...slot,
      confirmed: false,
      medicine,
      pills,
      openedPillCount: slot.open ? count : null,
    };
    const info = medicineCatalog[medicine];
    const weight = formatWeight(slotWeightGrams(nextSlot));
    return {
      ...state,
      selected: action.slot,
      slots: { ...state.slots, [action.slot]: nextSlot },
      notice: `已设置${action.slot}号药仓：${info.name} ${count}粒（${weight}）`,
    };
  }
  if (action.type === "toggle") {
    const slot = state.slots[action.slot];
    const open = !slot.open;
    const nextPlan = open
      ? updatePlanTasks(state.activePlan, (task) =>
          task.slot === action.slot &&
          (task.state === "PENDING" ||
            task.state === "REMINDING" ||
            task.state === undefined)
            ? { ...task, lidOpenedDuringWindow: true }
            : task,
        )
      : state.activePlan;
    return {
      ...state,
      selected: action.slot,
      activePlan: nextPlan,
      slots: {
        ...state.slots,
        [action.slot]: {
          ...slot,
          open,
          confirmed: open ? false : slot.confirmed,
          openedPillCount: open ? slot.pills.length : null,
        },
      },
      notice: open
        ? state.holding
          ? `点击${action.slot}号仓内放入${medicineCatalog[state.holding].name}`
          : "点击仓内药物取出，取出后按确认键提交服药"
        : "当前药仓已合上",
    };
  }
  const slot = state.slots[state.selected];
  switch (action.key) {
    case "up":
    case "down": {
      const selected = (
        action.key === "up"
          ? state.selected === 1
            ? 6
            : state.selected - 1
          : state.selected === 6
            ? 1
            : state.selected + 1
      ) as SlotId;
      return { ...state, selected, notice: "点击仓盖开合" };
    }
    case "confirm": {
      if (!slot.open) {
        return slot.confirmed
          ? state
          : { ...state, notice: "请先打开当前药仓，再按确认" };
      }
      const actionable = findActionableTaskForSlot(state, state.selected);
      if (actionable) {
        const baseline = slot.openedPillCount ?? slot.pills.length;
        const taken = Math.max(0, baseline - slot.pills.length);
        if (taken === 0) {
          return {
            ...state,
            notice: `请先从${state.selected}号仓取出药物，再按确认键完成服药`,
          };
        }
        const planned = Number.parseFloat(actionable.quantity);
        const nowIso = new Date().toISOString();
        const isLate =
          actionable.windowEnd !== undefined &&
          Date.parse(nowIso) > Date.parse(actionable.windowEnd);
        const status: TaskCompletionStatus =
          Number.isFinite(planned) && taken !== planned
            ? "PARTIAL"
            : isLate
              ? "TAKEN_LATE"
              : "TAKEN";
        const nextPlan = updatePlanTasks(state.activePlan, (task) =>
          task.taskId === actionable.taskId
            ? { ...task, state: status, updatedAt: nowIso }
            : task,
        );
        const clearReminder =
          state.activeReminder?.taskId === actionable.taskId;
        return {
          ...state,
          activePlan: nextPlan,
          activeReminder: clearReminder ? null : state.activeReminder,
          slots: {
            ...state.slots,
            [state.selected]: {
              ...slot,
              open: false,
              confirmed: true,
              openedPillCount: null,
              updatedAt: nowIso,
            },
          },
          notice:
            status === "PARTIAL"
              ? `已确认${state.selected}号仓实取 ${taken}${actionable.unit}（计划 ${actionable.quantity}${actionable.unit}，待复核）`
              : `已确认${state.selected}号仓服药 ${taken}${actionable.unit}，已上报服务端`,
        };
      }
      return {
        ...state,
        slots: {
          ...state.slots,
          [state.selected]: {
            ...slot,
            open: false,
            confirmed: true,
            openedPillCount: null,
          },
        },
        notice: "已确认并合盖，不生成取药记录",
      };
    }
    case "back":
      return {
        ...state,
        slots: {
          ...state.slots,
          [state.selected]: { ...slot, open: false, openedPillCount: null },
        },
        notice: "已返回，当前药仓已合上",
      };
  }
}
