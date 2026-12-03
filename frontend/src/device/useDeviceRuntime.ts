import { useCallback, useEffect, useRef, useState } from "react";
import {
  DeviceWebSocketClient,
  type DeviceWsConnectOptions,
  type WsClientSnapshot,
} from "../services/deviceWebSocket";
import type {
  DeviceFaultCode,
  DeviceFaultItem,
  GuardianMessageData,
  MissedDoseEventData,
  ServerToDeviceMessage,
} from "../protocol/websocket";
import {
  clearDeviceCredential,
  loadDeviceCredential,
  saveDeviceCredential,
} from "../services/deviceCredentialStore";
import {
  DevicePairingApiError,
  cancelPairingSession,
  claimDeviceToken,
  createPairingSession,
  deriveApiBaseUrlFromWs,
  deriveWsBaseUrlFromApi,
  fetchPairingStatus,
  issueWsTicket,
  refreshDeviceToken,
} from "../services/devicePairingApi";
import {
  BIND_CELEBRATION_MS,
  demoReducer,
  getBindingState,
  getPairingState,
  slotWeightGrams,
  type DemoAction,
  type DemoState,
  type FeedbackCue,
  type SlotId,
} from "./model";
import {
  applyServerPlanCommand,
  buildDeviceStatusData,
  buildPlanProgressSyncData,
  buildSlotTelemetryData,
  createSimulatedGuardianMessage,
  createSimulatedPlanCommand,
  createSimulatedRemindCommand,
  evaluateConfirmKey,
  evaluateMissedTasks,
} from "./protocolBridge";
import { formatDecimalGrams } from "../protocol/websocket";
import { useSharedDemo } from "./useSharedDemo";

const DEFAULT_API_BASE_URL = "";
const DEFAULT_DEVICE_ID = "demo-box-01";
const PAIRING_POLL_INTERVAL_MS = 1500;
const JWT_RENEW_THRESHOLD_MS = 24 * 60 * 60 * 1000;
const CLAIM_RETRY_ATTEMPTS = 3;
const CLAIM_RETRY_DELAY_MS = 900;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface UseDeviceRuntimeOptions {
  soundEnabled: boolean;
  refillPanelOpen: boolean;
  onAudioCues?: (cues: readonly FeedbackCue[]) => void;
}

export function useDeviceRuntime(options: UseDeviceRuntimeOptions) {
  const [state, rawDispatch, syncAvailable] = useSharedDemo();
  const stateRef = useRef<DemoState>(state);
  stateRef.current = state;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const clientRef = useRef<DeviceWebSocketClient | null>(null);
  // 后端 API 基准地址（默认同源，走 Vite / Nginx 代理，支持跨局域网访问）
  const apiBaseUrlRef = useRef<string>(DEFAULT_API_BASE_URL);
  // Proof-of-Possession 领票口令仅驻留内存，绝不写入 DemoState、二维码或 IndexedDB。
  const pairingClaimTokenRef = useRef<string | null>(null);
  const pairingRequestInFlightRef = useRef(false);
  // 设备 72 小时 JWT 仅驻留内存与同源 IndexedDB，绝不进入 React 渲染态或 BroadcastChannel。
  const deviceJwtRef = useRef<string | null>(null);
  const deviceJwtExpiresAtRef = useRef<string | null>(null);
  const [wsSnapshot, setWsSnapshot] = useState<WsClientSnapshot>(() => ({
    status: "disconnected",
    url: `${deriveWsBaseUrlFromApi(DEFAULT_API_BASE_URL)}/ws/device/${DEFAULT_DEVICE_ID}`,
    deviceId: DEFAULT_DEVICE_ID,
    connectionId: null,
    bindingEpoch: 1,
    lastError: null,
    pendingCount: 0,
    pendingMessages: [],
    logs: [],
  }));

  const emitStatus = useCallback((nextState: DemoState, nowIso?: string) => {
    const client = clientRef.current;
    if (!client) return;
    client.send(
      "DEVICE_STATUS",
      buildDeviceStatusData(nextState, {
        soundEnabled: optionsRef.current.soundEnabled,
        refillPanelOpen: optionsRef.current.refillPanelOpen,
        nowIso,
      }),
    );
  }, []);

  const emitProgress = useCallback((nextState: DemoState, nowIso?: string) => {
    const client = clientRef.current;
    if (!client) return;
    const progress = buildPlanProgressSyncData(nextState, nowIso);
    if (progress) {
      client.send("PLAN_PROGRESS_SYNC", progress);
    }
  }, []);

  const applyAndSync = useCallback(
    (action: DemoAction): DemoState => {
      const next = demoReducer(stateRef.current, action);
      stateRef.current = next;
      rawDispatch(action);
      return next;
    },
    [rawDispatch],
  );

  const handleServerMessage = useCallback(
    (message: ServerToDeviceMessage) => {
      const client = clientRef.current;
      if (!client) return;
      const nowIso = new Date().toISOString();

      switch (message.type) {
        case "SESSION_WELCOME": {
          const next = applyAndSync({
            type: "setConnection",
            status: "connected",
            bindingEpoch: message.data.bindingEpoch,
          });
          emitStatus(next, nowIso);
          client.send(
            "SLOT_TELEMETRY",
            buildSlotTelemetryData(next, "INITIAL_SYNC", undefined, nowIso),
          );
          emitProgress(next, nowIso);
          return;
        }

        case "PLAN_COMMAND": {
          const result = applyServerPlanCommand(stateRef.current, message, nowIso);
          client.send("PLAN_ACK", result.ack);
          if (result.ok) {
            const next = applyAndSync({
              type: "applyPlan",
              plan: result.plan,
              notice: result.notice,
            });
            emitStatus(next, nowIso);
            emitProgress(next, nowIso);
          } else {
            applyAndSync({ type: "rejectConfirm", notice: result.notice });
          }
          return;
        }

        case "REMIND_COMMAND": {
          const current = stateRef.current;
          const plan = current.activePlan;
          if (current.localPaused || current.clockTrusted === false) return;
          if (
            message.expiresAt &&
            Date.parse(nowIso) > Date.parse(message.expiresAt)
          ) {
            return;
          }
          if (
            !plan ||
            plan.status !== "ACTIVE" ||
            plan.planId !== message.data.planId ||
            plan.planVersion !== message.data.planVersion
          ) {
            return;
          }
          const task = plan.tasks.find((t) => t.taskId === message.data.taskId);
          if (
            !task ||
            (task.state !== undefined &&
              task.state !== "PENDING" &&
              task.state !== "REMINDING")
          ) {
            return;
          }

          const wasOpen = current.slots[message.data.slot].open;
          const next = applyAndSync({
            type: "receiveReminder",
            reminder: {
              planId: message.data.planId,
              planVersion: message.data.planVersion,
              taskId: message.data.taskId,
              slot: message.data.slot,
              trigger: message.data.trigger,
              scheduledAt: message.data.scheduledAt,
              windowEnd: message.data.windowEnd,
              repeatIndex: message.data.repeatIndex,
              startedAt: nowIso,
            },
            autoOpenLid: message.data.autoOpenLid,
          });

          if (message.data.playSound) {
            optionsRef.current.onAudioCues?.(
              !wasOpen && message.data.autoOpenLid
                ? ["lidOpen", "remind"]
                : ["remind"],
            );
          }

          client.send("DEVICE_EVENT", {
            bindingEpoch: message.data.bindingEpoch,
            kind: "REMINDER_STARTED",
            planId: message.data.planId,
            planVersion: message.data.planVersion,
            taskId: message.data.taskId,
            slot: message.data.slot,
            errorCode: null,
          });
          if (!wasOpen && message.data.autoOpenLid) {
            client.send("DEVICE_EVENT", {
              bindingEpoch: message.data.bindingEpoch,
              kind: "LID_OPENED",
              planId: message.data.planId,
              planVersion: message.data.planVersion,
              taskId: message.data.taskId,
              slot: message.data.slot,
              errorCode: null,
            });
            client.send(
              "SLOT_TELEMETRY",
              buildSlotTelemetryData(
                next,
                "SLOT_CHANGED",
                [message.data.slot],
                nowIso,
              ),
            );
          }
          emitStatus(next, nowIso);
          return;
        }

        case "GUARDIAN_MESSAGE": {
          const next = applyAndSync({
            type: "receiveGuardianMessage",
            message: message.data,
            deliveredAt: nowIso,
          });
          optionsRef.current.onAudioCues?.(["message"]);
          client.send("GUARDIAN_MESSAGE_ACK", {
            bindingEpoch: message.data.bindingEpoch,
            guardianMessageId: message.data.guardianMessageId,
            status: "DELIVERED",
            actedAt: nowIso,
          });
          emitStatus(next, nowIso);
          return;
        }

        case "SERVER_ACK": {
          if (message.data.status === "REJECTED") {
            applyAndSync({
              type: "rejectConfirm",
              notice: `服务端拒绝入账（${message.data.reasonCode ?? "UNKNOWN"}）`,
            });
          }
          return;
        }

        case "PING":
        case "PONG":
          return;
      }
    },
    [applyAndSync, emitProgress, emitStatus],
  );

  // 初始化 WebSocket 客户端实例
  useEffect(() => {
    const client = new DeviceWebSocketClient(
      {
        baseUrl: deriveWsBaseUrlFromApi(apiBaseUrlRef.current),
        deviceId: DEFAULT_DEVICE_ID,
      },
      {
        onServerMessage: (msg) => handleServerMessage(msg),
        onConnected: () => {
          const nowIso = new Date().toISOString();
          const next = applyAndSync({
            type: "setConnection",
            status: "connected",
          });
          emitStatus(next, nowIso);
          client.send(
            "SLOT_TELEMETRY",
            buildSlotTelemetryData(next, "INITIAL_SYNC", undefined, nowIso),
          );
          emitProgress(next, nowIso);
        },
        onSnapshot: (snap) => {
          setWsSnapshot(snap);
          if (stateRef.current.connectionStatus !== snap.status) {
            applyAndSync({
              type: "setConnection",
              status: snap.status,
              deviceId: snap.deviceId,
              bindingEpoch: snap.bindingEpoch,
            });
          }
        },
        onAuthInvalid: () => {
          deviceJwtRef.current = null;
          deviceJwtExpiresAtRef.current = null;
          void clearDeviceCredential();
          applyAndSync({
            type: "unbindDevice",
            notice: "设备授权已过期或已撤销：点击彩屏或按「确认」键重新扫码配对",
          });
        },
      },
    );
    clientRef.current = client;
    setWsSnapshot(client.getSnapshot());
    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, [applyAndSync, emitProgress, emitStatus, handleServerMessage]);

  const connectWithStoredJwt = useCallback(
    (deviceId: string, bindingEpoch: number) => {
      const client = clientRef.current;
      if (!client || !deviceJwtRef.current) return;
      client.setBindingEpoch(bindingEpoch);
      client.connect({
        baseUrl: deriveWsBaseUrlFromApi(apiBaseUrlRef.current),
        deviceId,
        ticketProvider: async () => {
          const jwt = deviceJwtRef.current;
          if (!jwt) {
            throw new DevicePairingApiError(
              401,
              "INVALID_DEVICE_TOKEN",
              "缺少设备 JWT，请重新扫码配对",
            );
          }
          const ticketRes = await issueWsTicket(apiBaseUrlRef.current, jwt);
          return ticketRes.ticket;
        },
      });
    },
    [],
  );

  // 页面刷新后从同源 IndexedDB 恢复有效 72 小时设备 JWT 并通过一次性 ws-ticket 自动重连
  useEffect(() => {
    let cancelled = false;
    void loadDeviceCredential().then((stored) => {
      if (cancelled || !stored) return;
      const expMs = Date.parse(stored.expiresAt);
      if (!Number.isFinite(expMs) || expMs <= Date.now()) {
        void clearDeviceCredential();
        return;
      }
      deviceJwtRef.current = stored.accessToken;
      deviceJwtExpiresAtRef.current = stored.expiresAt;
      applyAndSync({
        type: "restoreBoundDevice",
        deviceId: stored.deviceId,
        bindingEpoch: stored.bindingEpoch,
        deviceFingerprint: stored.deviceFingerprint,
      });
      connectWithStoredJwt(stored.deviceId, stored.bindingEpoch);
    });
    return () => {
      cancelled = true;
    };
  }, [applyAndSync, connectWithStoredJwt]);

  // 72 小时设备 JWT 在到期前 24 小时内自动续期并原子写回 IndexedDB
  useEffect(() => {
    let renewing = false;
    const maybeRenew = async () => {
      if (renewing) return;
      const jwt = deviceJwtRef.current;
      const expiresAt = deviceJwtExpiresAtRef.current;
      if (!jwt || !expiresAt) return;
      const remainingMs = Date.parse(expiresAt) - Date.now();
      if (!Number.isFinite(remainingMs) || remainingMs <= 0 || remainingMs > JWT_RENEW_THRESHOLD_MS) {
        return;
      }
      renewing = true;
      try {
        const refreshed = await refreshDeviceToken(apiBaseUrlRef.current, jwt);
        const binding = getBindingState(stateRef.current);
        const saved = await saveDeviceCredential({
          deviceId: refreshed.deviceId,
          bindingEpoch: refreshed.bindingEpoch,
          accessToken: refreshed.accessToken,
          expiresAt: refreshed.expiresAt,
          deviceFingerprint: binding.deviceFingerprint,
        });
        if (saved) {
          deviceJwtRef.current = refreshed.accessToken;
          deviceJwtExpiresAtRef.current = refreshed.expiresAt;
        }
      } catch (error) {
        if (error instanceof DevicePairingApiError && error.status === 401) {
          deviceJwtRef.current = null;
          deviceJwtExpiresAtRef.current = null;
          void clearDeviceCredential();
          clientRef.current?.disconnect();
          applyAndSync({
            type: "unbindDevice",
            notice: "设备授权续期被拒绝（已撤销或换绑），请重新扫码配对",
          });
        }
      } finally {
        renewing = false;
      }
    };

    const interval = window.setInterval(() => void maybeRenew(), 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void maybeRenew();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [applyAndSync]);

  // 定时扫描已超服药窗口且未按确认的任务，自动触发漏药上报
  useEffect(() => {
    const timer = window.setInterval(() => {
      const client = clientRef.current;
      if (!client) return;
      const nowIso = new Date().toISOString();
      const missed = evaluateMissedTasks(stateRef.current, nowIso);
      if (missed.length === 0) return;

      let latestState = stateRef.current;
      for (const item of missed) {
        latestState = applyAndSync({
          type: "markTaskMissed",
          taskId: item.taskId,
          detectedAt: item.detectedAt,
        });
        client.send("MISSED_DOSE_EVENT", item);
      }
      emitProgress(latestState, nowIso);
      emitStatus(latestState, nowIso);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [applyAndSync, emitProgress, emitStatus]);

  // 定时监控 180 秒配对会话过期、轮询服务端配对状态并自动领票上线，以及 1 秒庆祝态收尾
  const pairingPhase = state.pairing?.phase ?? "IDLE";
  const pairingSource = state.pairing?.source ?? "backend";
  const activePairingId = state.pairing?.pairingId ?? null;
  const pairingExpiresAt = state.pairing?.expiresAt ?? null;
  const celebrateUntilMs = state.pairing?.celebrateUntilMs ?? null;

  useEffect(() => {
    if (pairingPhase !== "PAIRING_ACTIVE" || !pairingExpiresAt) return;
    const expiresMs = Date.parse(pairingExpiresAt);
    if (!Number.isFinite(expiresMs)) return;
    const delay = Math.max(0, expiresMs - Date.now());
    const timer = window.setTimeout(() => {
      pairingClaimTokenRef.current = null;
      applyAndSync({ type: "expirePairing" });
      optionsRef.current.onAudioCues?.(["reject"]);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [applyAndSync, pairingExpiresAt, pairingPhase]);

  useEffect(() => {
    if (pairingPhase !== "BIND_CELEBRATING") return;
    const delay = Math.max(
      0,
      (celebrateUntilMs ?? Date.now() + BIND_CELEBRATION_MS) - Date.now(),
    );
    const timer = window.setTimeout(() => {
      applyAndSync({ type: "finishBindCelebration" });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [applyAndSync, celebrateUntilMs, pairingPhase]);

  const claimWithSerialRetry = useCallback(
    async (pairingId: string, claimToken: string) => {
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= CLAIM_RETRY_ATTEMPTS; attempt++) {
        try {
          return await claimDeviceToken(
            apiBaseUrlRef.current,
            pairingId,
            claimToken,
          );
        } catch (error) {
          lastError = error;
          const status =
            error instanceof DevicePairingApiError ? error.status : 0;
          if (status >= 400 && status < 500) {
            throw error;
          }
          if (attempt < CLAIM_RETRY_ATTEMPTS) {
            await sleep(CLAIM_RETRY_DELAY_MS * attempt);
          }
        }
      }
      throw lastError;
    },
    [],
  );

  // 轮询 GET /api/v1/device-pairing/sessions/{id}/status，收到 CONFIRMED 后自动 claim + ws-ticket 建连
  useEffect(() => {
    if (
      pairingPhase !== "PAIRING_ACTIVE" ||
      pairingSource !== "backend" ||
      !activePairingId
    ) {
      return;
    }
    let stopped = false;
    let inFlight = false;

    const pollOnce = async () => {
      if (stopped || inFlight) return;
      const claimToken = pairingClaimTokenRef.current;
      if (!claimToken) return;
      inFlight = true;
      try {
        const res = await fetchPairingStatus(
          apiBaseUrlRef.current,
          activePairingId,
          claimToken,
        );
        if (stopped) return;

        if (res.status === "EXPIRED") {
          pairingClaimTokenRef.current = null;
          applyAndSync({ type: "expirePairing" });
          optionsRef.current.onAudioCues?.(["reject"]);
          return;
        }
        if (res.status === "CANCELLED") {
          pairingClaimTokenRef.current = null;
          applyAndSync({ type: "cancelPairing", notice: "配对会话已在服务端取消" });
          return;
        }
        if (res.status === "CONFIRMED" || res.status === "CLAIMED") {
          const claimed = await claimWithSerialRetry(activePairingId, claimToken);
          stopped = true;
          const binding = getBindingState(stateRef.current);
          await saveDeviceCredential({
            deviceId: claimed.deviceId,
            bindingEpoch: claimed.bindingEpoch,
            accessToken: claimed.accessToken,
            expiresAt: claimed.expiresAt,
            deviceFingerprint: binding.deviceFingerprint,
          });
          deviceJwtRef.current = claimed.accessToken;
          deviceJwtExpiresAtRef.current = claimed.expiresAt;
          pairingClaimTokenRef.current = null;

          applyAndSync({
            type: "completePairing",
            deviceId: claimed.deviceId,
            bindingEpoch: claimed.bindingEpoch,
            patientDisplayName: null,
            celebrateUntilMs: Date.now() + BIND_CELEBRATION_MS,
          });
          optionsRef.current.onAudioCues?.(["confirm"]);
          connectWithStoredJwt(claimed.deviceId, claimed.bindingEpoch);
        }
      } catch (error) {
        if (stopped) return;
        const message =
          error instanceof Error ? error.message : "配对状态查询或领票失败，正在重试";
        if (error instanceof DevicePairingApiError) {
          if (error.status === 410 || error.status === 404 || error.status === 401) {
            pairingClaimTokenRef.current = null;
            applyAndSync({ type: "setPairingError", message });
            optionsRef.current.onAudioCues?.(["reject"]);
            stopped = true;
            return;
          }
        }
        applyAndSync({ type: "setPairingError", message });
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(() => void pollOnce(), PAIRING_POLL_INTERVAL_MS);
    void pollOnce();
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [
    activePairingId,
    applyAndSync,
    claimWithSerialRetry,
    connectWithStoredJwt,
    pairingPhase,
    pairingSource,
  ]);

  const requestPairingOpen = useCallback(() => {
    applyAndSync({ type: "requestPairingOpen" });
    optionsRef.current.onAudioCues?.(["key"]);
  }, [applyAndSync]);

  const confirmStartPairing = useCallback(() => {
    if (pairingRequestInFlightRef.current) return;
    pairingRequestInFlightRef.current = true;
    const binding = getBindingState(stateRef.current);

    void createPairingSession(apiBaseUrlRef.current, {
      deviceId: binding.deviceId,
      deviceKind: binding.deviceKind,
      deviceModel: binding.deviceModel,
      slotCount: 6,
    })
      .then((created) => {
        pairingClaimTokenRef.current = created.claimToken;
        applyAndSync({
          type: "activatePairing",
          source: "backend",
          deviceId: created.deviceId,
          pairingId: created.pairingId,
          fingerprint: created.fingerprint,
          qrPayload: created.qrPayload,
          shortCode: created.shortCode,
          expiresAt: created.expiresAt,
        });
        optionsRef.current.onAudioCues?.(["key"]);
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error
            ? error.message
            : "无法向服务端申请配对二维码，请检查后端服务";
        applyAndSync({ type: "setPairingError", message });
        optionsRef.current.onAudioCues?.(["reject"]);
      })
      .finally(() => {
        pairingRequestInFlightRef.current = false;
      });
  }, [applyAndSync]);

  const cancelPairing = useCallback(() => {
    const currentPairing = getPairingState(stateRef.current);
    const claimToken = pairingClaimTokenRef.current;
    pairingClaimTokenRef.current = null;
    if (
      currentPairing.phase === "PAIRING_ACTIVE" &&
      currentPairing.source === "backend" &&
      currentPairing.pairingId &&
      claimToken
    ) {
      void cancelPairingSession(
        apiBaseUrlRef.current,
        currentPairing.pairingId,
        claimToken,
      ).catch(() => {
        // Best-effort cancellation; local UI exits immediately.
      });
    }
    applyAndSync({ type: "cancelPairing" });
    optionsRef.current.onAudioCues?.(["key"]);
  }, [applyAndSync]);

  const simulateBindConfirmed = useCallback(
    (patientDisplayName = "演示用药人 · 张奶奶") => {
      const current = stateRef.current;
      const binding = getBindingState(current);
      const nextEpoch =
        binding.status === "BOUND" ? (binding.bindingEpoch ?? 1) + 1 : 1;
      pairingClaimTokenRef.current = null;
      applyAndSync({
        type: "completePairing",
        deviceId: binding.deviceId,
        bindingEpoch: nextEpoch,
        patientDisplayName,
        celebrateUntilMs: Date.now() + BIND_CELEBRATION_MS,
      });
      optionsRef.current.onAudioCues?.(["confirm"]);
    },
    [applyAndSync],
  );

  const unbindDevice = useCallback(() => {
    pairingClaimTokenRef.current = null;
    deviceJwtRef.current = null;
    deviceJwtExpiresAtRef.current = null;
    void clearDeviceCredential();
    clientRef.current?.disconnect();
    applyAndSync({ type: "unbindDevice" });
  }, [applyAndSync]);

  const dispatch = useCallback(
    (action: DemoAction) => {
      const client = clientRef.current;
      const before = stateRef.current;
      const nowIso = new Date().toISOString();
      const beforePairing = getPairingState(before);
      const beforeBinding = getBindingState(before);

      // 配对模式按键路由优先于常规服药确认，避免误触换绑或误报服药
      if (action.type === "key") {
        if (
          action.key === "confirm" &&
          (beforePairing.phase === "CONFIRM_OPEN" ||
            beforePairing.phase === "PAIRING_EXPIRED")
        ) {
          confirmStartPairing();
          return;
        }
        if (action.key === "back" && beforePairing.phase === "PAIRING_ACTIVE") {
          cancelPairing();
          return;
        }
        if (
          beforePairing.phase !== "IDLE" ||
          beforeBinding.status === "UNBOUND"
        ) {
          applyAndSync(action);
          return;
        }
      }

      // 核心边界：仅按下盒端「确认」键时触发 INTAKE_CONFIRMED 判定
      if (action.type === "key" && action.key === "confirm") {
        const evaluation = evaluateConfirmKey(before, nowIso);
        if (evaluation.kind === "REJECT_NO_PILL_TAKEN") {
          applyAndSync({ type: "rejectConfirm", notice: evaluation.notice });
          return;
        }
        if (evaluation.kind === "INTAKE_CONFIRMED") {
          const { intake, notice } = evaluation;
          const next = applyAndSync({
            type: "completeTaskConfirm",
            slot: intake.slot,
            taskId: intake.taskId,
            status: intake.status,
            confirmedAt: intake.confirmedAt,
            notice,
          });
          client?.send("INTAKE_CONFIRMED", intake);
          client?.send("DEVICE_EVENT", {
            bindingEpoch: intake.bindingEpoch,
            kind: "LID_CLOSED",
            planId: intake.planId,
            planVersion: intake.planVersion,
            taskId: intake.taskId,
            slot: intake.slot,
            errorCode: null,
          });
          client?.send(
            "SLOT_TELEMETRY",
            buildSlotTelemetryData(next, "SLOT_CHANGED", [intake.slot], nowIso),
          );
          emitProgress(next, nowIso);
          emitStatus(next, nowIso);
          return;
        }
      }

      const next = applyAndSync(action);
      if (!client) return;
      const bindingEpoch = next.bindingEpoch ?? 1;
      const plan = next.activePlan;

      if (action.type === "toggle") {
        const opened = next.slots[action.slot].open;
        if (opened !== before.slots[action.slot].open) {
          client.send("DEVICE_EVENT", {
            bindingEpoch,
            kind: opened ? "LID_OPENED" : "LID_CLOSED",
            planId: plan?.planId ?? null,
            planVersion: plan?.planVersion ?? null,
            taskId:
              next.activeReminder?.slot === action.slot
                ? next.activeReminder.taskId
                : null,
            slot: action.slot,
            errorCode: null,
          });
          client.send(
            "SLOT_TELEMETRY",
            buildSlotTelemetryData(next, "SLOT_CHANGED", [action.slot], nowIso),
          );
          emitStatus(next, nowIso);
        }
        return;
      }

      if (
        action.type === "place" ||
        action.type === "take" ||
        action.type === "configureSlot"
      ) {
        const beforeSlot = before.slots[action.slot];
        const afterSlot = next.slots[action.slot];
        if (
          beforeSlot.pills.length !== afterSlot.pills.length ||
          beforeSlot.medicine !== afterSlot.medicine
        ) {
          client.send(
            "SLOT_TELEMETRY",
            buildSlotTelemetryData(next, "SLOT_CHANGED", [action.slot], nowIso),
          );
        }
        return;
      }

      if (action.type === "key" && (action.key === "back" || action.key === "confirm")) {
        const slotId = before.selected;
        if (before.slots[slotId].open && !next.slots[slotId].open) {
          client.send("DEVICE_EVENT", {
            bindingEpoch,
            kind: "LID_CLOSED",
            planId: plan?.planId ?? null,
            planVersion: plan?.planVersion ?? null,
            taskId: null,
            slot: slotId,
            errorCode: null,
          });
          client.send(
            "SLOT_TELEMETRY",
            buildSlotTelemetryData(next, "SLOT_CHANGED", [slotId], nowIso),
          );
          emitStatus(next, nowIso);
        }
        return;
      }

      if (action.type === "markGuardianMessageRead") {
        client.send("GUARDIAN_MESSAGE_ACK", {
          bindingEpoch,
          guardianMessageId: action.guardianMessageId,
          status: "READ",
          actedAt: action.readAt,
        });
        emitStatus(next, nowIso);
        return;
      }

      if (action.type === "setLocalPaused") {
        client.send("DEVICE_EVENT", {
          bindingEpoch,
          kind: "LOCAL_PAUSED",
          planId: plan?.planId ?? null,
          planVersion: plan?.planVersion ?? null,
          taskId: null,
          slot: null,
          errorCode: null,
        });
        emitStatus(next, nowIso);
      }
    },
    [applyAndSync, cancelPairing, confirmStartPairing, emitProgress, emitStatus],
  );

  const connectWs = useCallback((connectOptions: DeviceWsConnectOptions) => {
    if (connectOptions.baseUrl !== undefined) {
      apiBaseUrlRef.current = deriveApiBaseUrlFromWs(connectOptions.baseUrl);
    }
    const useStoredJwt = !connectOptions.token && Boolean(deviceJwtRef.current);
    clientRef.current?.connect({
      ...connectOptions,
      baseUrl: connectOptions.baseUrl
        ? deriveWsBaseUrlFromApi(connectOptions.baseUrl)
        : deriveWsBaseUrlFromApi(apiBaseUrlRef.current),
      ticketProvider: useStoredJwt
        ? async () => {
            const jwt = deviceJwtRef.current;
            if (!jwt) {
              throw new DevicePairingApiError(
                401,
                "INVALID_DEVICE_TOKEN",
                "缺少设备 JWT，请重新扫码配对",
              );
            }
            const ticketRes = await issueWsTicket(apiBaseUrlRef.current, jwt);
            return ticketRes.ticket;
          }
        : null,
    });
  }, []);

  const disconnectWs = useCallback(() => {
    clientRef.current?.disconnect();
  }, []);

  const sendFullTelemetry = useCallback(() => {
    const nowIso = new Date().toISOString();
    clientRef.current?.send(
      "SLOT_TELEMETRY",
      buildSlotTelemetryData(stateRef.current, "ON_DEMAND", undefined, nowIso),
    );
  }, []);

  const sendDeviceStatus = useCallback(() => {
    emitStatus(stateRef.current, new Date().toISOString());
  }, [emitStatus]);

  const sendPlanProgress = useCallback(() => {
    emitProgress(stateRef.current, new Date().toISOString());
  }, [emitProgress]);

  const simulatePlanSync = useCallback(
    (variant: "initial" | "updated" | "paused") => {
      const client = clientRef.current;
      if (!client) return;
      const current = stateRef.current;
      const prevVersion =
        current.activePlan?.source === "backend"
          ? current.activePlan.planVersion
          : null;
      const nextVersion = (prevVersion ?? 3) + 1;
      const msg = createSimulatedPlanCommand({
        deviceId: current.deviceId ?? DEFAULT_DEVICE_ID,
        bindingEpoch: current.bindingEpoch ?? 1,
        planVersion: nextVersion,
        previousVersion: prevVersion,
        variant,
      });
      client.injectSimulatedServerMessage(msg);
    },
    [],
  );

  const simulateReminder = useCallback((taskId?: string) => {
    const client = clientRef.current;
    if (!client) return;
    let current = stateRef.current;

    // 若尚未同步过服务端计划，先模拟下发一次初始计划再触发提醒
    if (!current.activePlan || current.activePlan.source !== "backend") {
      const initMsg = createSimulatedPlanCommand({
        deviceId: current.deviceId ?? DEFAULT_DEVICE_ID,
        bindingEpoch: current.bindingEpoch ?? 1,
        planVersion: (current.activePlan?.planVersion ?? 3) + 1,
        previousVersion: null,
        variant: "initial",
      });
      client.injectSimulatedServerMessage(initMsg);
      current = stateRef.current;
    }

    const plan = current.activePlan;
    if (!plan || plan.status !== "ACTIVE") return;
    const task =
      (taskId ? plan.tasks.find((t) => t.taskId === taskId) : null) ??
      plan.tasks.find(
        (t) =>
          t.state === "PENDING" ||
          t.state === "REMINDING" ||
          t.state === undefined,
      );
    if (!task) {
      applyAndSync({
        type: "rejectConfirm",
        notice: "当前计划中已无待服任务可提醒",
      });
      return;
    }
    const msg = createSimulatedRemindCommand({
      deviceId: current.deviceId ?? DEFAULT_DEVICE_ID,
      bindingEpoch: current.bindingEpoch ?? 1,
      planId: plan.planId,
      planVersion: plan.planVersion,
      task,
    });
    client.injectSimulatedServerMessage(msg);
  }, [applyAndSync]);

  const simulateGuardianMessage = useCallback(
    (textContent: string, priority: GuardianMessageData["priority"] = "NORMAL") => {
      const client = clientRef.current;
      if (!client) return;
      const current = stateRef.current;
      const msg = createSimulatedGuardianMessage({
        deviceId: current.deviceId ?? DEFAULT_DEVICE_ID,
        bindingEpoch: current.bindingEpoch ?? 1,
        textContent,
        priority,
        relatedTaskId: current.activeReminder?.taskId ?? null,
      });
      client.injectSimulatedServerMessage(msg);
    },
    [],
  );

  const triggerMissedDoseNow = useCallback(
    (taskId?: string) => {
      const client = clientRef.current;
      if (!client) return;
      const current = stateRef.current;
      const plan = current.activePlan;
      if (!plan || plan.tasks.length === 0) return;

      const task =
        (taskId ? plan.tasks.find((t) => t.taskId === taskId) : null) ??
        plan.tasks.find(
          (t) =>
            t.state === "REMINDING" ||
            t.state === "PENDING" ||
            t.state === undefined,
        );
      if (!task) {
        applyAndSync({
          type: "rejectConfirm",
          notice: "当前没有可判定为漏药的待服任务",
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const slot = current.slots[task.slot];
      const opened = Boolean(task.lidOpenedDuringWindow);
      const event: MissedDoseEventData = {
        bindingEpoch: plan.bindingEpoch ?? current.bindingEpoch ?? 1,
        planId: plan.planId,
        planVersion: plan.planVersion,
        taskId: task.taskId,
        slot: task.slot,
        medicineKind: task.medicineKind ?? slot.medicine ?? "tablet",
        plannedQuantity: task.quantity,
        unit: task.unit,
        scheduledAt: task.scheduledAt ?? nowIso,
        windowEnd: task.windowEnd ?? nowIso,
        detectedAt: nowIso,
        remindedCount: task.remindedCount ?? 0,
        lidOpenedDuringWindow: opened,
        reason: opened ? "OPENED_WITHOUT_CONFIRM" : "WINDOW_EXPIRED_NO_OPEN",
        slotRemainingCount: slot.pills.length,
        slotWeightGrams: formatDecimalGrams(slotWeightGrams(slot)),
      };

      const next = applyAndSync({
        type: "markTaskMissed",
        taskId: task.taskId,
        detectedAt: nowIso,
      });
      client.send("MISSED_DOSE_EVENT", event);
      emitProgress(next, nowIso);
      emitStatus(next, nowIso);
    },
    [applyAndSync, emitProgress, emitStatus],
  );

  const toggleFault = useCallback(
    (code: DeviceFaultCode, slot: SlotId | null = null) => {
      const client = clientRef.current;
      const current = stateRef.current;
      const nowIso = new Date().toISOString();
      const existing = current.activeFaults ?? [];
      const hasFault = existing.some(
        (item) => item.code === code && item.slot === slot,
      );

      const faultMessages: Record<DeviceFaultCode, string> = {
        LID_STUCK: `${slot ?? ""}号仓盖检测到卡阻`,
        SCALE_SENSOR_FAULT: `${slot ?? ""}号仓称重传感器读数异常`,
        CLOCK_UNTRUSTED: "设备本地时钟漂移，已暂停自动执行",
        STORAGE_WRITE_ERROR: "本地待同步队列存储写入失败",
        LOW_BATTERY: "设备电量低于 15%，请及时充电",
      };

      const nextFaults: DeviceFaultItem[] = hasFault
        ? existing.filter((item) => !(item.code === code && item.slot === slot))
        : [
            ...existing,
            {
              code,
              slot,
              message: faultMessages[code],
              detectedAt: nowIso,
            },
          ];

      const next = applyAndSync({
        type: "setDiagnostics",
        clockTrusted:
          code === "CLOCK_UNTRUSTED" ? hasFault : current.clockTrusted,
        batteryPercent:
          code === "LOW_BATTERY" ? (hasFault ? 92 : 12) : current.batteryPercent,
        charging:
          code === "LOW_BATTERY" ? hasFault : current.charging,
        faults: nextFaults,
      });

      client?.send("DEVICE_EVENT", {
        bindingEpoch: next.bindingEpoch ?? 1,
        kind:
          code === "CLOCK_UNTRUSTED" && !hasFault
            ? "CLOCK_UNTRUSTED"
            : hasFault
              ? "FAULT_CLEARED"
              : "DEVICE_FAULT",
        planId: next.activePlan?.planId ?? null,
        planVersion: next.activePlan?.planVersion ?? null,
        taskId: null,
        slot,
        errorCode: hasFault ? null : code,
      });
      emitStatus(next, nowIso);
    },
    [applyAndSync, emitStatus],
  );

  const markMessageRead = useCallback(
    (guardianMessageId: string) => {
      dispatch({
        type: "markGuardianMessageRead",
        guardianMessageId,
        readAt: new Date().toISOString(),
      });
    },
    [dispatch],
  );

  const ackNextPendingLocally = useCallback(() => {
    clientRef.current?.ackPendingMessageLocally();
  }, []);

  const clearLogs = useCallback(() => {
    clientRef.current?.clearLogs();
  }, []);

  return {
    state,
    dispatch,
    syncAvailable,
    wsSnapshot,
    connectWs,
    disconnectWs,
    sendFullTelemetry,
    sendDeviceStatus,
    sendPlanProgress,
    simulatePlanSync,
    simulateReminder,
    simulateGuardianMessage,
    triggerMissedDoseNow,
    toggleFault,
    markMessageRead,
    ackNextPendingLocally,
    clearLogs,
    requestPairingOpen,
    confirmStartPairing,
    cancelPairing,
    simulateBindConfirmed,
    unbindDevice,
  };
}
