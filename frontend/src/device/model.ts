export const slotIds = [1, 2, 3, 4, 5, 6] as const;
export type SlotId = (typeof slotIds)[number];
export type DeviceKey = "up" | "down" | "confirm" | "back";

export const medicineKinds = ["tablet", "capsule", "oval"] as const;
export type MedicineKind = (typeof medicineKinds)[number];

export interface MedicineInfo {
  kind: MedicineKind;
  name: string;
  shortLabel: string;
  weightGrams: number;
}

export const medicineCatalog: Record<MedicineKind, MedicineInfo> = {
  tablet: {
    kind: "tablet",
    name: "白色药片",
    shortLabel: "药片 0.5g",
    weightGrams: 0.5,
  },
  capsule: {
    kind: "capsule",
    name: "双色胶囊",
    shortLabel: "胶囊 0.8g",
    weightGrams: 0.8,
  },
  oval: {
    kind: "oval",
    name: "绿色包衣片",
    shortLabel: "包衣片 0.3g",
    weightGrams: 0.3,
  },
};

export const MAX_SLOT_PILLS = 6;

export interface SlotState {
  open: boolean;
  confirmed: boolean;
  medicine: MedicineKind | null;
  pills: readonly MedicineKind[];
}

export interface ActivePlanTask {
  taskId: string;
  slot: SlotId;
  timeLabel: string;
  quantity: string;
  unit: string;
}

export interface ActiveMedicationPlan {
  planId: string;
  planVersion: number;
  status: "ACTIVE" | "PAUSED";
  source: "demo" | "backend";
  title: string;
  tasks: readonly ActivePlanTask[];
}

export interface DemoState {
  selected: SlotId;
  slots: Record<SlotId, SlotState>;
  holding: MedicineKind | null;
  activePlan: ActiveMedicationPlan | null;
  notice: string;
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
  | { type: "applyPlan"; plan: ActiveMedicationPlan | null };

export const defaultActivePlan: ActiveMedicationPlan = {
  planId: "plan-demo-01",
  planVersion: 3,
  status: "ACTIVE",
  source: "demo",
  title: "每日用药计划",
  tasks: [
    { taskId: "t1", slot: 1, timeLabel: "08:00", quantity: "1", unit: "粒" },
    { taskId: "t2", slot: 2, timeLabel: "14:30", quantity: "2", unit: "片" },
    { taskId: "t3", slot: 2, timeLabel: "20:00", quantity: "2", unit: "片" },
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
};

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
  return `${state.selected}号药仓，${slot.open ? "已打开" : "已合盖"}${content}${slot.confirmed ? "，已确认演示操作" : ""}`;
}

/** 设备发出的提示音类别；仅用于本地演示反馈，不代表业务事件。 */
export type FeedbackCue =
  | "key"
  | "lidOpen"
  | "lidClose"
  | "confirm"
  | "reject"
  | "pick"
  | "place"
  | "take";

/** 根据动作前后的状态推导设备应发出的提示音，顺序即播放顺序。 */
export function feedbackCues(
  state: DemoState,
  action: DemoAction,
): FeedbackCue[] {
  if (action.type === "select" || action.type === "applyPlan") return [];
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
    else if (!state.slots[slot].open && !state.slots[slot].confirmed)
      cues.push("reject");
  }
  return cues;
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  if (action.type === "applyPlan") {
    const plan = action.plan;
    return {
      ...state,
      activePlan: plan,
      notice: plan
        ? plan.status === "PAUSED"
          ? `用药计划 v${plan.planVersion} 已暂停`
          : `已同步用药计划 v${plan.planVersion}（${plan.tasks.length}项）`
        : "当前无活跃用药计划",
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
      notice: `已取出${info.name}，${action.slot}号仓重 ${formatWeight(slotWeightGrams(nextSlot))}`,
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
    return {
      ...state,
      selected: action.slot,
      slots: {
        ...state.slots,
        [action.slot]: {
          ...slot,
          open,
          confirmed: open ? false : slot.confirmed,
        },
      },
      notice: open
        ? state.holding
          ? `点击${action.slot}号仓内放入${medicineCatalog[state.holding].name}`
          : "点击仓内药物取出，或按确认键完成演示"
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
    case "confirm":
      return slot.open
        ? {
            ...state,
            slots: {
              ...state.slots,
              [state.selected]: { ...slot, open: false, confirmed: true },
            },
            notice: "已确认并合盖，不生成取药记录",
          }
        : slot.confirmed
          ? state
          : { ...state, notice: "请先打开当前药仓，再按确认" };
    case "back":
      return {
        ...state,
        slots: { ...state.slots, [state.selected]: { ...slot, open: false } },
        notice: "已返回，当前药仓已合上",
      };
  }
}
