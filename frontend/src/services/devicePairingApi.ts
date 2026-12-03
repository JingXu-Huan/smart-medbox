import type { DeviceKind } from "../device/model";

export interface CreatedPairingSessionResponse {
  pairingId: string;
  deviceId: string;
  fingerprint: string;
  qrPayload: string;
  shortCode: string;
  claimToken: string;
  expiresAt: string;
}

export type ServerPairingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CLAIMED"
  | "EXPIRED"
  | "CANCELLED";

export interface PairingStatusResponse {
  pairingId: string;
  deviceId: string;
  status: ServerPairingStatus;
  expiresAt: string;
  claimExpiresAt: string | null;
}

export interface ClaimedDeviceTokenResponse {
  deviceId: string;
  bindingEpoch: number;
  accessToken: string;
  tokenType: string;
  expiresAt: string;
}

export interface WsTicketResponse {
  ticket: string;
  deviceId: string;
  bindingEpoch: number;
  expiresAt: string;
}

export class DevicePairingApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "DevicePairingApiError";
    this.status = status;
    this.code = code;
  }
}

export function normalizeApiBaseUrl(apiBaseUrl: string): string {
  return apiBaseUrl.trim().replace(/\/+$/, "");
}

export function deriveWsBaseUrlFromApi(apiBaseUrl: string): string {
  const trimmed = normalizeApiBaseUrl(apiBaseUrl);
  if (!trimmed) {
    if (typeof window !== "undefined" && window.location?.host) {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${proto}//${window.location.host}`;
    }
    return "ws://127.0.0.1:8080";
  }
  if (trimmed.startsWith("https://")) {
    return `wss://${trimmed.slice("https://".length)}`;
  }
  if (trimmed.startsWith("http://")) {
    return `ws://${trimmed.slice("http://".length)}`;
  }
  if (trimmed.startsWith("ws://") || trimmed.startsWith("wss://")) {
    return trimmed;
  }
  return `ws://${trimmed}`;
}

export function deriveApiBaseUrlFromWs(wsBaseUrl: string): string {
  const trimmed = normalizeApiBaseUrl(wsBaseUrl);
  if (!trimmed) return "";
  if (trimmed.startsWith("wss://")) {
    return `https://${trimmed.slice("wss://".length)}`;
  }
  if (trimmed.startsWith("ws://")) {
    return `http://${trimmed.slice("ws://".length)}`;
  }
  return trimmed;
}

function humanizeErrorCode(status: number, code: string): string {
  switch (code) {
    case "RATE_LIMITED":
      return "请求过于频繁，请稍后重试";
    case "DEVICE_DISABLED":
      return "该设备已被停用，无法配对或上线";
    case "DEVICE_KIND_MISMATCH":
      return "设备 ID 已被其他形态设备占用";
    case "PAIRING_EXPIRED":
    case "CLAIM_WINDOW_EXPIRED":
      return "配对会话或领票窗口已过期，请刷新二维码重新配对";
    case "PAIRING_CANCELLED":
      return "配对会话已取消";
    case "INVALID_DEVICE_TOKEN":
      return "设备授权已过期或已撤销，请重新扫码配对";
    case "INVALID_CLAIM_TOKEN":
      return "配对领票凭证无效，请重新生成二维码";
    case "DEVICE_PAIRING_UNAVAILABLE":
      return "后端配对服务暂不可用（请检查数据库与 MEDBOX_DEVICE_JWT_SECRET 配置）";
    default:
      return status === 0
        ? "无法连接后端配对服务，请确认 Spring Boot 服务已启动"
        : `配对请求失败（${code || `HTTP ${status}`}）`;
  }
}

async function requestJson<T>(
  apiBaseUrl: string,
  path: string,
  init: RequestInit,
): Promise<T> {
  const url = `${normalizeApiBaseUrl(apiBaseUrl)}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      ...init,
    });
  } catch {
    throw new DevicePairingApiError(
      0,
      "NETWORK_ERROR",
      humanizeErrorCode(0, "NETWORK_ERROR"),
    );
  }

  let body: unknown = null;
  try {
    const text = await response.text();
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const code =
      body &&
      typeof body === "object" &&
      "code" in body &&
      typeof (body as { code?: unknown }).code === "string"
        ? (body as { code: string }).code
        : `HTTP_${response.status}`;
    throw new DevicePairingApiError(
      response.status,
      code,
      humanizeErrorCode(response.status, code),
    );
  }

  return body as T;
}

export async function createPairingSession(
  apiBaseUrl: string,
  params: {
    deviceId?: string;
    deviceKind?: DeviceKind;
    deviceModel?: string;
    slotCount?: 6;
  },
): Promise<CreatedPairingSessionResponse> {
  const payload: Record<string, unknown> = {
    deviceKind: params.deviceKind ?? "VIRTUAL",
    deviceModel: params.deviceModel ?? "MB6-V1",
    slotCount: params.slotCount ?? 6,
  };
  if (params.deviceId) {
    payload.deviceId = params.deviceId;
  }
  return requestJson<CreatedPairingSessionResponse>(
    apiBaseUrl,
    "/api/v1/device-pairing/sessions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchPairingStatus(
  apiBaseUrl: string,
  pairingId: string,
  claimToken: string,
): Promise<PairingStatusResponse> {
  return requestJson<PairingStatusResponse>(
    apiBaseUrl,
    `/api/v1/device-pairing/sessions/${encodeURIComponent(pairingId)}/status`,
    {
      method: "GET",
      headers: { "X-Pairing-Claim": claimToken },
    },
  );
}

export async function cancelPairingSession(
  apiBaseUrl: string,
  pairingId: string,
  claimToken: string,
): Promise<PairingStatusResponse> {
  return requestJson<PairingStatusResponse>(
    apiBaseUrl,
    `/api/v1/device-pairing/sessions/${encodeURIComponent(pairingId)}/cancel`,
    {
      method: "POST",
      headers: { "X-Pairing-Claim": claimToken },
    },
  );
}

export async function claimDeviceToken(
  apiBaseUrl: string,
  pairingId: string,
  claimToken: string,
): Promise<ClaimedDeviceTokenResponse> {
  return requestJson<ClaimedDeviceTokenResponse>(
    apiBaseUrl,
    `/api/v1/device-pairing/sessions/${encodeURIComponent(pairingId)}/claim`,
    {
      method: "POST",
      headers: { "X-Pairing-Claim": claimToken },
    },
  );
}

export async function issueWsTicket(
  apiBaseUrl: string,
  deviceJwt: string,
): Promise<WsTicketResponse> {
  return requestJson<WsTicketResponse>(apiBaseUrl, "/api/v1/device/ws-ticket", {
    method: "POST",
    headers: { Authorization: `Bearer ${deviceJwt}` },
  });
}

export async function refreshDeviceToken(
  apiBaseUrl: string,
  deviceJwt: string,
): Promise<ClaimedDeviceTokenResponse> {
  return requestJson<ClaimedDeviceTokenResponse>(
    apiBaseUrl,
    "/api/v1/device/token/refresh",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${deviceJwt}` },
    },
  );
}
