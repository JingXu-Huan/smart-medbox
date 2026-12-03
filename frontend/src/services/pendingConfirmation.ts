// 不保存二维码、短口令或 Bearer；每个账号只允许一个未解决的确认。
export type PendingConfirmation = {
  actorId: string;
  patientId: string;
  deviceId: string;
  key: string;
};

function storageKey(actorId: string): string {
  return `smart-medbox-pending-confirmation:${actorId}`;
}

export function readPending(actorId: string): PendingConfirmation | null {
  const raw = sessionStorage.getItem(storageKey(actorId));
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (typeof value !== "object" || value === null) throw new Error("恢复记录无效");
  const item = value as Record<string, unknown>;
  if (item.actorId !== actorId || typeof item.patientId !== "string" ||
      typeof item.deviceId !== "string" || typeof item.key !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(item.key)) {
    throw new Error("恢复记录无效");
  }
  return item as PendingConfirmation;
}

export function writePending(pending: PendingConfirmation): void {
  const key = storageKey(pending.actorId);
  const existing = readPending(pending.actorId);
  if (existing && existing.key !== pending.key) throw new Error("已有待恢复的确认");
  sessionStorage.setItem(key, JSON.stringify(pending));
  const saved = readPending(pending.actorId);
  if (!saved || saved.key !== pending.key || saved.patientId !== pending.patientId ||
      saved.deviceId !== pending.deviceId) throw new Error("无法保存恢复记录");
}

export function clearPending(pending: PendingConfirmation): void {
  // 不允许旧请求的完成回调删除随后创建的恢复记录。
  const saved = readPending(pending.actorId);
  if (saved && saved.key === pending.key) sessionStorage.removeItem(storageKey(pending.actorId));
}
