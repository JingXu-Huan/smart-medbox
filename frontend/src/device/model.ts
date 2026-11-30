export const slotIds = [1, 2, 3, 4, 5, 6] as const;
export type SlotId = (typeof slotIds)[number];
export type DeviceKey = "up" | "down" | "confirm" | "back";

export interface SlotState {
  open: boolean;
  confirmed: boolean;
}
export interface DemoState {
  selected: SlotId;
  slots: Record<SlotId, SlotState>;
  notice: string;
}
export type DemoAction =
  | { type: "select"; slot: SlotId }
  | { type: "toggle"; slot: SlotId }
  | { type: "key"; key: DeviceKey };

export const initialState: DemoState = {
  selected: 2,
  slots: {
    1: { open: false, confirmed: false },
    2: { open: false, confirmed: false },
    3: { open: false, confirmed: false },
    4: { open: false, confirmed: false },
    5: { open: false, confirmed: false },
    6: { open: false, confirmed: false },
  },
  notice: "点击仓盖开合，按盒上按键操作",
};

export function describeSlot(state: DemoState) {
  const slot = state.slots[state.selected];
  return `${state.selected}号药仓，${slot.open ? "已打开" : "已合盖"}${slot.confirmed ? "，已确认演示操作" : ""}`;
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  if (action.type === "select")
    return { ...state, selected: action.slot, notice: "点击仓盖开合" };
  if (action.type === "toggle") {
    const slot = state.slots[action.slot];
    const open = !slot.open;
    return {
      ...state,
      selected: action.slot,
      slots: {
        ...state.slots,
        [action.slot]: { open, confirmed: open ? false : slot.confirmed },
      },
      notice: open ? "可按确认键完成本次演示" : "当前药仓已合上",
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
