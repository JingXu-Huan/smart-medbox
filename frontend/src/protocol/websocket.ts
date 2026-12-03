import type { MedicineKind, SlotId } from "../device/model";

export const WS_SCHEMA_VERSION = "1.0" as const;
export const DEVICE_FIRMWARE_VERSION = "sim-web-1.0.0" as const;

export type ServerToDeviceType =
  | "SESSION_WELCOME"
  | "PLAN_COMMAND"
  | "REMIND_COMMAND"
  | "GUARDIAN_MESSAGE"
  | "SERVER_ACK"
  | "PING"
  | "PONG";

export type DeviceToServerType =
  | "PLAN_ACK"
  | "GUARDIAN_MESSAGE_ACK"
  | "SLOT_TELEMETRY"
  | "INTAKE_CONFIRMED"
  | "PLAN_PROGRESS_SYNC"
  | "MISSED_DOSE_EVENT"
  | "DEVICE_STATUS"
  | "DEVICE_EVENT"
  | "PING"
  | "PONG";

export type WsMessageType = ServerToDeviceType | DeviceToServerType;

export interface WsMessage<TType extends WsMessageType, TData> {
  schemaVersion: typeof WS_SCHEMA_VERSION;
  type: TType;
  messageId: string;
  deviceId: string;
  occurredAt: string;
  connectionId: string | null;
  eventSeq?: number;
  expiresAt?: string;
  data: TData;
}

// ── 服务端 → 虚拟设备 ────────────────────────────────────────

export interface SessionWelcomeData {
  connectionId: string;
  bindingEpoch: number;
  serverTime: string;
  latestPlanId: string | null;
  latestPlanVersion: number | null;
}

export type PlanAction = "REPLACE" | "PAUSE" | "CANCEL";

export type PlanChangeType =
  | "INITIAL_SYNC"
  | "CREATED"
  | "UPDATED"
  | "PAUSED"
  | "RESUMED"
  | "CANCELLED";

export interface PlanTaskPayload {
  taskId: string;
  slot: SlotId;
  medicineKind: MedicineKind;
  scheduledAt: string;
  windowEnd: string;
  quantity: string;
  unit: string;
  instructions?: string | null;
}

export interface PlanCommandData {
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  previousVersion: number | null;
  action: PlanAction;
  changeType: PlanChangeType;
  changeSummary?: string | null;
  title: string;
  effectiveAt: string;
  validUntil: string;
  timezone: string;
  tasks: PlanTaskPayload[];
}

export type RemindTrigger = "SCHEDULED" | "REPEAT" | "MANUAL_GUARDIAN";

export interface RemindCommandData {
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  taskId: string;
  slot: SlotId;
  trigger: RemindTrigger;
  scheduledAt: string;
  windowEnd: string;
  repeatIndex: number;
  autoOpenLid: boolean;
  playSound: boolean;
}

export type GuardianMessageKind = "TEXT" | "VOICE" | "TEXT_AND_VOICE";
export type MessagePriority = "NORMAL" | "URGENT";

export interface GuardianMessageData {
  bindingEpoch: number;
  guardianMessageId: string;
  senderId: string;
  senderName: string;
  kind: GuardianMessageKind;
  textContent: string | null;
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  priority: MessagePriority;
  requireAck: boolean;
  relatedTaskId?: string | null;
  createdAt: string;
  displayUntil?: string | null;
}

export interface ServerAckData {
  ackMessageId: string;
  status: "ACCEPTED" | "DUPLICATE" | "REJECTED";
  reasonCode: string | null;
}

// ── 虚拟设备 → 服务端 ────────────────────────────────────────

export type PlanAckReasonCode =
  | "EXPIRED"
  | "STALE_VERSION"
  | "INVALID_TASK"
  | "CLOCK_UNTRUSTED";

export interface PlanAckData {
  commandId: string;
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  result: "APPLIED" | "REJECTED";
  reasonCode: PlanAckReasonCode | null;
}

export interface GuardianMessageAckData {
  bindingEpoch: number;
  guardianMessageId: string;
  status: "DELIVERED" | "READ" | "PLAYED";
  actedAt: string;
}

export type TelemetryTrigger =
  | "INITIAL_SYNC"
  | "SLOT_CHANGED"
  | "PERIODIC"
  | "ON_DEMAND";

export interface SlotInventoryItem {
  slot: SlotId;
  lidOpen: boolean;
  medicineKind: MedicineKind | null;
  pillCount: number;
  weightGrams: string;
  weightUnit: "g";
  sensorStatus: "OK" | "CALIBRATING" | "FAULT";
  updatedAt: string;
}

export interface SlotTelemetryData {
  bindingEpoch: number;
  trigger: TelemetryTrigger;
  isFullSnapshot: boolean;
  slots: SlotInventoryItem[];
}

export type TaskCompletionStatus =
  | "TAKEN"
  | "TAKEN_LATE"
  | "PARTIAL"
  | "SKIPPED_BY_USER";

export interface IntakeConfirmedData {
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  taskId: string;
  slot: SlotId;
  status: TaskCompletionStatus;
  plannedQuantity: string;
  actualQuantity: string;
  unit: string;
  weightDeltaGrams: string | null;
  confirmedAt: string;
  source: "DEVICE_SELF";
}

export type PlanTaskState =
  | "PENDING"
  | "REMINDING"
  | "TAKEN"
  | "TAKEN_LATE"
  | "PARTIAL"
  | "MISSED"
  | "SKIPPED";

export interface PlanTaskProgressItem {
  taskId: string;
  slot: SlotId;
  state: PlanTaskState;
  updatedAt: string;
}

export interface PlanProgressSyncData {
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  planStatus: "ACTIVE" | "PAUSED" | "LOCAL_PAUSED";
  tasks: PlanTaskProgressItem[];
}

export type MissedDoseReason =
  | "WINDOW_EXPIRED_NO_OPEN"
  | "OPENED_WITHOUT_CONFIRM"
  | "WEIGHT_UNCHANGED";

export interface MissedDoseEventData {
  bindingEpoch: number;
  planId: string;
  planVersion: number;
  taskId: string;
  slot: SlotId;
  medicineKind: MedicineKind;
  plannedQuantity: string;
  unit: string;
  scheduledAt: string;
  windowEnd: string;
  detectedAt: string;
  remindedCount: number;
  lidOpenedDuringWindow: boolean;
  reason: MissedDoseReason;
  slotRemainingCount: number;
  slotWeightGrams: string;
}

export type DeviceOperatingState =
  | "IDLE"
  | "REMINDING"
  | "REFILLING"
  | "LOCAL_PAUSED"
  | "FAULT";

export type DeviceFaultCode =
  | "LID_STUCK"
  | "SCALE_SENSOR_FAULT"
  | "CLOCK_UNTRUSTED"
  | "STORAGE_WRITE_ERROR"
  | "LOW_BATTERY";

export interface DeviceFaultItem {
  code: DeviceFaultCode;
  slot: SlotId | null;
  message: string;
  detectedAt: string;
}

export interface DeviceStatusData {
  bindingEpoch: number;
  online: boolean;
  operatingState: DeviceOperatingState;
  appliedPlanId: string | null;
  appliedPlanVersion: number | null;
  selectedSlot: SlotId;
  openSlots: SlotId[];
  soundEnabled: boolean;
  batteryPercent: number;
  charging: boolean;
  clockTrusted: boolean;
  deviceTime: string;
  unreadMessageCount: number;
  activeFaults: DeviceFaultItem[];
  firmwareVersion: string;
}

export type DeviceEventKind =
  | "REMINDER_STARTED"
  | "LID_OPENED"
  | "LID_CLOSED"
  | "DEVICE_FAULT"
  | "FAULT_CLEARED"
  | "CLOCK_UNTRUSTED"
  | "LOCAL_PAUSED";

export interface DeviceEventData {
  bindingEpoch: number;
  kind: DeviceEventKind;
  planId: string | null;
  planVersion: number | null;
  taskId: string | null;
  slot: SlotId | null;
  errorCode: DeviceFaultCode | null;
}

export interface HeartbeatData {
  timestamp: string;
}

// ── 判别联合类型 ─────────────────────────────────────────────

export type ServerToDeviceMessage =
  | WsMessage<"SESSION_WELCOME", SessionWelcomeData>
  | WsMessage<"PLAN_COMMAND", PlanCommandData>
  | WsMessage<"REMIND_COMMAND", RemindCommandData>
  | WsMessage<"GUARDIAN_MESSAGE", GuardianMessageData>
  | WsMessage<"SERVER_ACK", ServerAckData>
  | WsMessage<"PING", HeartbeatData>
  | WsMessage<"PONG", HeartbeatData>;

export type DeviceToServerMessage =
  | WsMessage<"PLAN_ACK", PlanAckData>
  | WsMessage<"GUARDIAN_MESSAGE_ACK", GuardianMessageAckData>
  | WsMessage<"SLOT_TELEMETRY", SlotTelemetryData>
  | WsMessage<"INTAKE_CONFIRMED", IntakeConfirmedData>
  | WsMessage<"PLAN_PROGRESS_SYNC", PlanProgressSyncData>
  | WsMessage<"MISSED_DOSE_EVENT", MissedDoseEventData>
  | WsMessage<"DEVICE_STATUS", DeviceStatusData>
  | WsMessage<"DEVICE_EVENT", DeviceEventData>
  | WsMessage<"PING", HeartbeatData>
  | WsMessage<"PONG", HeartbeatData>;

export type AnyWsMessage = ServerToDeviceMessage | DeviceToServerMessage;

export const RELIABLE_UPLINK_TYPES = new Set<DeviceToServerType>([
  "INTAKE_CONFIRMED",
  "MISSED_DOSE_EVENT",
  "DEVICE_EVENT",
]);

const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidDeviceId(deviceId: string): boolean {
  return DEVICE_ID_PATTERN.test(deviceId);
}

export function createMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const hex = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .slice(1);
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

export function buildDeviceWsUrl(
  baseUrl: string,
  deviceId: string,
  token?: string,
): string {
  if (!isValidDeviceId(deviceId)) {
    throw new Error("设备标识格式无效，仅允许 1–64 位字母、数字、下划线或连字符");
  }
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  const path = normalized.endsWith("/ws/device")
    ? `${normalized}/${encodeURIComponent(deviceId)}`
    : `${normalized}/ws/device/${encodeURIComponent(deviceId)}`;
  if (!token || !token.trim()) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}ticket=${encodeURIComponent(token.trim())}`;
}

export function createDeviceMessage<TType extends DeviceToServerType, TData>(params: {
  type: TType;
  deviceId: string;
  connectionId: string | null;
  data: TData;
  eventSeq?: number;
  occurredAt?: string;
  messageId?: string;
}): WsMessage<TType, TData> {
  const envelope: WsMessage<TType, TData> = {
    schemaVersion: WS_SCHEMA_VERSION,
    type: params.type,
    messageId: params.messageId ?? createMessageId(),
    deviceId: params.deviceId,
    occurredAt: params.occurredAt ?? new Date().toISOString(),
    connectionId: params.connectionId,
    data: params.data,
  };
  if (params.eventSeq !== undefined) {
    envelope.eventSeq = params.eventSeq;
  }
  return envelope;
}

const VALID_SERVER_TYPES = new Set<string>([
  "SESSION_WELCOME",
  "PLAN_COMMAND",
  "REMIND_COMMAND",
  "GUARDIAN_MESSAGE",
  "SERVER_ACK",
  "PING",
  "PONG",
]);

export function parseServerMessage(raw: string): ServerToDeviceMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Record<string, unknown>;
    if (candidate.schemaVersion !== WS_SCHEMA_VERSION) return null;
    if (typeof candidate.type !== "string" || !VALID_SERVER_TYPES.has(candidate.type)) {
      return null;
    }
    if (
      typeof candidate.messageId !== "string" ||
      typeof candidate.deviceId !== "string" ||
      typeof candidate.occurredAt !== "string" ||
      !candidate.data ||
      typeof candidate.data !== "object"
    ) {
      return null;
    }
    return parsed as ServerToDeviceMessage;
  } catch {
    return null;
  }
}

export function formatDecimalGrams(grams: number): string {
  return grams.toFixed(1);
}

export const WS_APP_SUBPROTOCOL = "medbox.v1" as const;
export const WS_TICKET_SUBPROTOCOL_PREFIX = "medbox.ticket." as const;

export function buildWsSubprotocols(ticket?: string | null): string[] {
  const trimmed = ticket?.trim();
  if (!trimmed) return [WS_APP_SUBPROTOCOL];
  return [WS_APP_SUBPROTOCOL, `${WS_TICKET_SUBPROTOCOL_PREFIX}${trimmed}`];
}
