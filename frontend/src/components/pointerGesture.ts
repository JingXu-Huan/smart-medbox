import type { DeviceKey, MedicineKind, SlotId } from "../device/model";

export type PickAction =
  | { type: "toggle"; slot: SlotId }
  | { type: "well"; slot: SlotId }
  | { type: "pill"; slot: SlotId; index: number }
  | { type: "key"; key: DeviceKey }
  | { type: "pick"; medicine: MedicineKind }
  | { type: "screen" };
interface Point {
  pointerId: number;
  clientX: number;
  clientY: number;
}
function targetId(action: PickAction | null) {
  if (!action) return null;
  switch (action.type) {
    case "toggle":
      return `slot:${action.slot}`;
    case "well":
      return `well:${action.slot}`;
    case "pill":
      return `pill:${action.slot}:${action.index}`;
    case "key":
      return `key:${action.key}`;
    case "pick":
      return `tray:${action.medicine}`;
    case "screen":
      return "screen";
  }
}

// Remember maximum movement, including a drag that returns to its starting point.
export class PointerGesture {
  private start: (Point & { action: PickAction | null }) | null = null;
  private dragged = false;
  begin(point: Point, action: PickAction | null) {
    this.start = {
      pointerId: point.pointerId,
      clientX: point.clientX,
      clientY: point.clientY,
      action,
    };
    this.dragged = false;
  }
  move(point: Point) {
    if (!this.start || point.pointerId !== this.start.pointerId) return;
    if (
      Math.hypot(
        point.clientX - this.start.clientX,
        point.clientY - this.start.clientY,
      ) > 6
    )
      this.dragged = true;
  }
  finish(point: Point, action: PickAction | null) {
    this.move(point);
    const result =
      this.start &&
      point.pointerId === this.start.pointerId &&
      !this.dragged &&
      targetId(this.start.action) === targetId(action)
        ? this.start.action
        : null;
    this.cancel();
    return result;
  }
  cancel() {
    this.start = null;
    this.dragged = false;
  }
  get isDragging() {
    return this.start !== null && this.dragged;
  }
}
