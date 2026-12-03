export type Patient = {
  patientId: string;
  displayName: string;
  relationship: "SELF" | "GUARDIAN";
};

export type ManagementContext = {
  actorId: string;
  displayName: string;
  roles: { code: string; displayName: string }[];
  permissions: string[];
  patients: Patient[];
};

export type PairingPreview = {
  deviceId: string;
  deviceModel: string;
  fingerprint: string;
  patientId: string;
  conflictType: "NONE" | "PATIENT_HAS_DEVICE" | "DEVICE_BOUND_OTHER" | "BOTH";
};

export type BindingResult = {
  bindingId: string;
  deviceId: string;
  bindingEpoch: number;
  boundAt: string;
};

export type CurrentBinding = BindingResult & {
  connectionStatus: "ONLINE" | "OFFLINE" | "UNKNOWN";
};

export type ConfirmationStatus =
  | { status: "SUCCEEDED"; binding: BindingResult }
  | { status: "REJECTED" | "CANCELLED" | "PENDING" | "UNKNOWN" };

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export class ContractError extends Error {}

async function api(path: string, options: {
  method?: "GET" | "POST";
  token?: string;
  body?: unknown;
  idempotencyKey?: string;
} = {}): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new ApiError(response.status);
    if (response.status === 204) return undefined;
    try {
      return await response.json();
    } catch (cause) {
      if (controller.signal.aborted) throw cause;
      throw new ContractError("无效的服务端响应");
    }
  } finally {
    window.clearTimeout(timeout);
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBinding(value: unknown): value is BindingResult {
  return record(value) && typeof value.bindingId === "string" &&
    typeof value.deviceId === "string" && typeof value.bindingEpoch === "number" &&
    Number.isSafeInteger(value.bindingEpoch) && value.bindingEpoch > 0 &&
    typeof value.boundAt === "string";
}

function confirmationStatus(value: unknown, expectedDeviceId: string): ConfirmationStatus {
  if (!record(value) || typeof value.status !== "string") throw new ContractError("确认状态响应无效");
  if (value.status === "SUCCEEDED") {
    if (!isBinding(value.binding) || value.binding.deviceId !== expectedDeviceId) {
      throw new ContractError("确认结果与原设备不一致");
    }
    return { status: "SUCCEEDED", binding: value.binding };
  }
  if (value.status === "REJECTED" || value.status === "CANCELLED" ||
      value.status === "PENDING" || value.status === "UNKNOWN") {
    return { status: value.status };
  }
  throw new ContractError("确认状态响应无效");
}

export async function login(username: string, password: string): Promise<{ accessToken: string; expiresAt: string }> {
  const result = await api("/api/v1/auth/login/password", {
    method: "POST", body: { username, password },
  });
  if (!record(result) || typeof result.accessToken !== "string" || !result.accessToken ||
      typeof result.expiresAt !== "string" || !Number.isFinite(Date.parse(result.expiresAt))) {
    throw new ContractError("登录响应缺少令牌");
  }
  return { accessToken: result.accessToken, expiresAt: result.expiresAt };
}

export async function getContext(token: string): Promise<ManagementContext> {
  const result = await api("/api/v1/auth/me", { token });
  if (!record(result) || typeof result.actorId !== "string" ||
      typeof result.displayName !== "string" || !Array.isArray(result.roles) ||
      !result.roles.every((role: unknown) => record(role) && typeof role.code === "string" && typeof role.displayName === "string") ||
      !Array.isArray(result.permissions) || !result.permissions.every((permission: unknown) => typeof permission === "string") ||
      !Array.isArray(result.patients) || !result.patients.every((patient: unknown) =>
        record(patient) && typeof patient.patientId === "string" && typeof patient.displayName === "string" &&
        (patient.relationship === "SELF" || patient.relationship === "GUARDIAN"))) {
    throw new ContractError("登录上下文尚未提供");
  }
  return result as ManagementContext;
}

export async function logout(token: string): Promise<void> {
  await api("/api/v1/auth/logout", { method: "POST", token });
}

export async function previewPairing(token: string, patientId: string, pairingInput: string): Promise<PairingPreview> {
  const result = await api("/api/v1/device-bindings/preview", {
    method: "POST", token, body: { patientId, pairingInput },
  });
  if (!record(result) || typeof result.deviceId !== "string" ||
      typeof result.deviceModel !== "string" || typeof result.fingerprint !== "string" ||
      result.patientId !== patientId || typeof result.conflictType !== "string" ||
      !["NONE", "PATIENT_HAS_DEVICE", "DEVICE_BOUND_OTHER", "BOTH"].includes(result.conflictType)) {
    throw new ContractError("预检响应不符合约定");
  }
  return result as PairingPreview;
}

export async function confirmPairing(token: string, patientId: string, pairingInput: string,
  confirmRebind: boolean, idempotencyKey: string, expectedDeviceId: string): Promise<BindingResult> {
  const result = await api("/api/v1/device-bindings/confirm", {
    method: "POST", token, body: { patientId, pairingInput, confirmRebind }, idempotencyKey,
  });
  if (!isBinding(result) || result.deviceId !== expectedDeviceId) {
    throw new ContractError("绑定响应不符合约定");
  }
  return result;
}

export async function getCurrentBinding(token: string, patientId: string): Promise<CurrentBinding | null> {
  const result = await api(`/api/v1/device-bindings/current?patientId=${encodeURIComponent(patientId)}`, { token });
  if (!record(result) || !("binding" in result)) throw new ContractError("当前绑定响应无效");
  if (result.binding === null) return null;
  const binding = result.binding;
  if (!isBinding(binding) || !record(binding)) {
    throw new ContractError("当前绑定响应无效");
  }
  const connectionStatus = (binding as Record<string, unknown>).connectionStatus;
  if (connectionStatus !== "ONLINE" && connectionStatus !== "OFFLINE" && connectionStatus !== "UNKNOWN") {
    throw new ContractError("当前绑定响应无效");
  }
  return { ...binding, connectionStatus };
}

export async function getConfirmation(token: string, patientId: string, key: string, deviceId: string): Promise<ConfirmationStatus> {
  const result = await api(`/api/v1/device-bindings/confirmations/${encodeURIComponent(key)}?patientId=${encodeURIComponent(patientId)}`, { token });
  return confirmationStatus(result, deviceId);
}

export async function cancelConfirmation(token: string, patientId: string, key: string, deviceId: string): Promise<ConfirmationStatus> {
  const result = await api(`/api/v1/device-bindings/confirmations/${encodeURIComponent(key)}/cancel`, {
    method: "POST", token, body: { patientId },
  });
  return confirmationStatus(result, deviceId);
}
