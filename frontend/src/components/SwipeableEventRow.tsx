import { useRef, useState, type PointerEvent } from "react";

export type SwipeEventItem = {
  id: string;
  slot: number;
  level: "warn" | "info";
  title: string;
  detail: string;
  countsAsDose?: boolean;
};

type Props = {
  item: SwipeEventItem;
  isOpen: boolean;
  onOpenChange: (id: string | null) => void;
  onResolve: (item: SwipeEventItem) => void;
  onSnooze: (item: SwipeEventItem) => void;
};

const ACTION_WIDTH = 128;

export function SwipeableEventRow({ item, isOpen, onOpenChange, onResolve, onSnooze }: Props) {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [exiting, setExiting] = useState<"resolve" | "snooze" | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseOffset: number;
    axis: "pending" | "x" | "y";
    currentOffset: number;
  } | null>(null);

  const offset = dragOffset !== null ? dragOffset : isOpen ? -ACTION_WIDTH : 0;
  const revealRatio = Math.min(1, Math.max(0, -offset / ACTION_WIDTH));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || exiting) return;
    const baseOffset = isOpen ? -ACTION_WIDTH : 0;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseOffset,
      axis: "pending",
      currentOffset: baseOffset,
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ignore */ }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (drag.axis === "pending") {
      if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        drag.axis = "y";
        return;
      }
      drag.axis = "x";
    }
    if (drag.axis !== "x") return;

    let next = drag.baseOffset + dx;
    if (next > 0) {
      next = next * 0.18;
    } else if (next < -ACTION_WIDTH) {
      next = -ACTION_WIDTH + (next + ACTION_WIDTH) * 0.25;
    }
    drag.currentOffset = next;
    setDragOffset(next);
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* ignore */ }

    if (!cancelled) {
      if (drag.axis === "x") {
        if (drag.currentOffset <= -52) {
          onOpenChange(item.id);
        } else {
          onOpenChange(null);
        }
      } else if (isOpen) {
        onOpenChange(null);
      }
    }
    setDragOffset(null);
  };

  const triggerAction = (kind: "resolve" | "snooze") => {
    if (exiting) return;
    setExiting(kind);
    window.setTimeout(() => {
      if (kind === "resolve") onResolve(item);
      else onSnooze(item);
    }, 340);
  };

  const actionScale = 0.58 + revealRatio * 0.42;

  return (
    <div className={`health-swipe-row ${exiting ? "is-exiting" : ""}`}>
      <div
        className="health-swipe-actions"
        style={{ opacity: Math.min(1, revealRatio * 1.25) }}
        aria-hidden={revealRatio < 0.2}
      >
        <button
          type="button"
          className="health-swipe-action is-snooze"
          style={{ transform: `scale(${actionScale})` }}
          tabIndex={isOpen ? 0 : -1}
          onClick={() => triggerAction("snooze")}
        >
          <span className="health-swipe-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5v4.5l3 1.8" />
            </svg>
          </span>
          <span>暂缓</span>
        </button>
        <button
          type="button"
          className="health-swipe-action is-resolve"
          style={{ transform: `scale(${actionScale})` }}
          tabIndex={isOpen ? 0 : -1}
          onClick={() => triggerAction("resolve")}
        >
          <span className="health-swipe-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
          <span>已解决</span>
        </button>
      </div>

      <div
        className={`health-swipe-front ${dragOffset !== null ? "is-dragging" : ""}`}
        style={{ transform: `translate3d(${offset}px, 0, 0)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
      >
        <div className="health-list-left">
          <span className={`health-event-dot ${item.level === "warn" ? "is-warn" : "is-info"}`} aria-hidden="true"></span>
          <div className="health-list-meta">
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
          </div>
        </div>
        <span className="health-swipe-cue" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </span>
      </div>
    </div>
  );
}
