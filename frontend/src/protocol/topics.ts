export const topicSuffixes = {
  plan: "cmd/plan",
  remind: "cmd/remind",
  ack: "event/ack",
  intake: "event/intake",
  device: "event/device",
  online: "state/online",
} as const;

export function topicFor(deviceId: string, kind: keyof typeof topicSuffixes) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(deviceId)) {
    throw new Error("设备标识格式无效");
  }
  return `medbox/${deviceId}/${topicSuffixes[kind]}`;
}

export interface DeviceMessage<T> {
  schemaVersion: "1.0";
  type: string;
  messageId: string;
  deviceId: string;
  occurredAt: string | null;
  connectionId: string | null;
  eventSeq?: number;
  data: T;
}
