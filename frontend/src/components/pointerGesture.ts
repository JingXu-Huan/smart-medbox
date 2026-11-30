import type { DemoAction } from "../device/model";

export type PickAction = Exclude<DemoAction, { type: "select" }>;
interface Point {
  pointerId: number;
  clientX: number;
  clientY: number;
}
function targetId(action: PickAction | null) {
  if (!action) return null;
  return action.type === "toggle" ? `slot:${action.slot}` : `key:${action.key}`;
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
