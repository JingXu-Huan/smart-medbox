import {
  RELIABLE_UPLINK_TYPES,
  buildDeviceWsUrl,
  buildWsSubprotocols,
  createDeviceMessage,
  parseServerMessage,
  type AnyWsMessage,
  type DeviceToServerMessage,
  type DeviceToServerType,
  type ServerToDeviceMessage,
  type WsMessage,
} from "../protocol/websocket";

export type WsConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export interface WsTrafficEntry {
  id: string;
  direction: "IN" | "OUT";
  simulated: boolean;
  type: AnyWsMessage["type"];
  messageId: string;
  timestamp: string;
  summary: string;
  payload: AnyWsMessage;
}

export interface WsClientSnapshot {
  status: WsConnectionStatus;
  url: string;
  deviceId: string;
  connectionId: string | null;
  bindingEpoch: number;
  lastError: string | null;
  pendingCount: number;
  pendingMessages: readonly DeviceToServerMessage[];
  logs: readonly WsTrafficEntry[];
}

export interface DeviceWsConnectOptions {
  baseUrl: string;
  deviceId: string;
  /** Optional static ticket (sent strictly via Sec-WebSocket-Protocol, never URL). */
  token?: string;
  /** Async provider fetching a fresh 30s single-use wsTicket per connect/reconnect. */
  ticketProvider?: (() => Promise<string>) | null;
}

interface DeviceWsCallbacks {
  onServerMessage: (message: ServerToDeviceMessage, simulated: boolean) => void;
  onConnected?: (connectionId: string | null) => void;
  onSnapshot?: (snapshot: WsClientSnapshot) => void;
  onAuthInvalid?: (reason: string) => void;
}

const MAX_LOGS = 60;
const HEARTBEAT_MS = 30_000;
const MAX_BACKOFF_MS = 15_000;

function queueStorageKey(deviceId: string) {
  return `smart-medbox:ws-pending:${deviceId}`;
}

function seqStorageKey(deviceId: string) {
  return `smart-medbox:ws-seq:${deviceId}`;
}

function safeReadStorage(key: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function summarizeMessage(msg: AnyWsMessage): string {
  switch (msg.type) {
    case "SESSION_WELCOME":
      return `建连成功 · 纪元 #${msg.data.bindingEpoch} · 最新计划 v${msg.data.latestPlanVersion ?? 0}`;
    case "PLAN_COMMAND":
      return `${msg.data.changeType} · ${msg.data.title} v${msg.data.planVersion}（${msg.data.tasks.length}项）`;
    case "REMIND_COMMAND":
      return `${msg.data.slot}号仓用药提醒（第${msg.data.repeatIndex}次 · ${msg.data.trigger}）`;
    case "GUARDIAN_MESSAGE":
      return `${msg.data.senderName}：${msg.data.textContent?.slice(0, 22) ?? "[语音留言]"}`;
    case "SERVER_ACK":
      return `入账回执 ${msg.data.status}（${msg.data.ackMessageId.slice(0, 8)}）`;
    case "PLAN_ACK":
      return `计划 v${msg.data.planVersion} ${msg.data.result}${msg.data.reasonCode ? `（${msg.data.reasonCode}）` : ""}`;
    case "GUARDIAN_MESSAGE_ACK":
      return `留言 ${msg.data.status}`;
    case "SLOT_TELEMETRY":
      return `${msg.data.isFullSnapshot ? "全量六仓" : `${msg.data.slots.map((s) => `${s.slot}仓`).join("/")}`}遥测（${msg.data.trigger}）`;
    case "INTAKE_CONFIRMED":
      return `${msg.data.slot}号仓确认取药 ${msg.data.actualQuantity}${msg.data.unit}（${msg.data.status}）`;
    case "PLAN_PROGRESS_SYNC":
      return `进度对账 v${msg.data.planVersion}（${msg.data.tasks.length}项）`;
    case "MISSED_DOSE_EVENT":
      return `${msg.data.slot}号仓漏药告警（${msg.data.reason}）`;
    case "DEVICE_STATUS":
      return `状态 ${msg.data.operatingState} · 电量 ${msg.data.batteryPercent}%`;
    case "DEVICE_EVENT":
      return `${msg.data.slot ? `${msg.data.slot}号仓 ` : ""}${msg.data.kind}`;
    case "PING":
      return "心跳 PING";
    case "PONG":
      return "心跳 PONG";
  }
}

export class DeviceWebSocketClient {
  private socket: WebSocket | null = null;
  private status: WsConnectionStatus = "disconnected";
  private baseUrl: string;
  private deviceId: string;
  private token: string;
  private ticketProvider: (() => Promise<string>) | null = null;
  private connectAttemptId = 0;
  private connectionId: string | null = null;
  private bindingEpoch = 1;
  private lastError: string | null = null;
  private manualClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private eventSeq = 0;
  private pendingQueue: DeviceToServerMessage[] = [];
  private logs: WsTrafficEntry[] = [];
  private callbacks: DeviceWsCallbacks;

  constructor(
    initial: { baseUrl: string; deviceId: string; token?: string },
    callbacks: DeviceWsCallbacks,
  ) {
    this.baseUrl = initial.baseUrl;
    this.deviceId = initial.deviceId;
    this.token = initial.token ?? "";
    this.callbacks = callbacks;
    this.loadPersistedState();
  }

  getSnapshot(): WsClientSnapshot {
    return {
      status: this.status,
      url: this.safeBuildUrl(),
      deviceId: this.deviceId,
      connectionId: this.connectionId,
      bindingEpoch: this.bindingEpoch,
      lastError: this.lastError,
      pendingCount: this.pendingQueue.length,
      pendingMessages: [...this.pendingQueue],
      logs: [...this.logs],
    };
  }

  setBindingEpoch(epoch: number) {
    if (epoch > 0) {
      if (epoch !== this.bindingEpoch) {
        this.eventSeq = 0;
        this.pendingQueue = [];
        safeWriteStorage(seqStorageKey(this.deviceId), "0");
        this.persistPendingQueue();
      }
      this.bindingEpoch = epoch;
      this.emitSnapshot();
    }
  }

  connect(options?: Partial<DeviceWsConnectOptions>) {
    if (options?.baseUrl !== undefined) this.baseUrl = options.baseUrl;
    if (options?.deviceId !== undefined && options.deviceId !== this.deviceId) {
      this.deviceId = options.deviceId;
      this.loadPersistedState();
    }
    if (options?.token !== undefined) this.token = options.token;
    if (options?.ticketProvider !== undefined) {
      this.ticketProvider = options.ticketProvider;
    }

    this.clearTimers();
    const attemptId = ++this.connectAttemptId;
    if (this.socket) {
      this.manualClose = true;
      this.socket.close(1000, "reconnecting");
      this.socket = null;
    }

    let url: string;
    try {
      // Never put device JWT or wsTicket into URL query parameters.
      url = buildDeviceWsUrl(this.baseUrl, this.deviceId);
    } catch (error) {
      this.status = "disconnected";
      this.lastError = error instanceof Error ? error.message : "连接地址无效";
      this.emitSnapshot();
      return;
    }

    if (typeof WebSocket === "undefined") {
      this.status = "disconnected";
      this.lastError = "当前环境不支持 WebSocket";
      this.emitSnapshot();
      return;
    }

    this.manualClose = false;
    this.lastError = null;
    this.status = this.reconnectAttempts > 0 ? "reconnecting" : "connecting";
    this.emitSnapshot();

    if (this.ticketProvider) {
      void this.ticketProvider()
        .then((freshTicket) => {
          if (this.manualClose || this.connectAttemptId !== attemptId) return;
          this.openSocket(url, buildWsSubprotocols(freshTicket), attemptId);
        })
        .catch((error: unknown) => {
          if (this.manualClose || this.connectAttemptId !== attemptId) return;
          const status =
            error && typeof error === "object" && "status" in error
              ? Number((error as { status?: unknown }).status)
              : 0;
          const message =
            error instanceof Error ? error.message : "获取 WebSocket 握手票据失败";
          this.lastError = message;
          if (status === 401 || status === 403) {
            this.manualClose = true;
            this.status = "disconnected";
            this.emitSnapshot();
            this.callbacks.onAuthInvalid?.(message);
            return;
          }
          this.scheduleReconnect();
        });
      return;
    }

    this.openSocket(url, buildWsSubprotocols(this.token), attemptId);
  }

  private openSocket(url: string, protocols: string[], attemptId: number) {
    if (this.manualClose || this.connectAttemptId !== attemptId) return;
    try {
      const ws = new WebSocket(url, protocols);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.status = "connected";
        this.reconnectAttempts = 0;
        this.lastError = null;
        this.startHeartbeat();
        this.flushPendingQueue();
        this.emitSnapshot();
        this.callbacks.onConnected?.(this.connectionId);
      };

      ws.onmessage = (event: MessageEvent) => {
        if (this.socket !== ws || typeof event.data !== "string") return;
        const message = parseServerMessage(event.data);
        if (!message) {
          this.lastError = "收到无法解析的服务端消息帧";
          this.emitSnapshot();
          return;
        }
        this.handleIncoming(message, false);
      };

      ws.onerror = () => {
        if (this.socket !== ws) return;
        this.lastError = "WebSocket 连接失败，请确认 Spring Boot 服务端已启动且票据有效";
        this.emitSnapshot();
      };

      ws.onclose = (event: CloseEvent) => {
        if (this.socket !== ws) return;
        this.socket = null;
        this.connectionId = null;
        this.clearHeartbeat();
        if (this.manualClose) {
          this.status = "disconnected";
          this.emitSnapshot();
          return;
        }
        // 4002 = server explicitly closed due to unbind/rebind/revocation.
        if (event.code === 4002) {
          this.manualClose = true;
          this.status = "disconnected";
          this.lastError = "设备绑定已变更或已解绑，请重新扫码配对";
          this.emitSnapshot();
          this.callbacks.onAuthInvalid?.(event.reason || "BINDING_CHANGED");
          return;
        }
        this.scheduleReconnect();
      };
    } catch (error) {
      this.status = "disconnected";
      this.lastError = error instanceof Error ? error.message : "无法建立 WebSocket 连接";
      this.emitSnapshot();
    }
  }

  disconnect() {
    this.manualClose = true;
    this.connectAttemptId += 1;
    this.reconnectAttempts = 0;
    this.clearTimers();
    if (this.socket) {
      this.socket.close(1000, "client_disconnect");
      this.socket = null;
    }
    this.connectionId = null;
    this.status = "disconnected";
    this.lastError = null;
    this.emitSnapshot();
  }

  send<TType extends DeviceToServerType, TData>(
    type: TType,
    data: TData,
  ): WsMessage<TType, TData> {
    const isReliable = RELIABLE_UPLINK_TYPES.has(type);
    const eventSeq = isReliable ? this.nextEventSeq() : undefined;
    const message = createDeviceMessage({
      type,
      deviceId: this.deviceId,
      connectionId: this.connectionId,
      data,
      eventSeq,
    }) as DeviceToServerMessage;

    if (isReliable) {
      this.pendingQueue.push(message);
      this.persistPendingQueue();
    }

    const transmitted = this.transmit(message);
    this.pushLog("OUT", !transmitted && !isReliable, message);
    this.emitSnapshot();
    return message as WsMessage<TType, TData>;
  }

  /**
   * 仅用于本地无后端时的联调模拟：按真实服务端帧格式注入下行消息并走完整解析链路。
   */
  injectSimulatedServerMessage(message: ServerToDeviceMessage) {
    this.handleIncoming(message, true);
  }

  ackPendingMessageLocally(messageId?: string) {
    const target = messageId
      ? this.pendingQueue.find((item) => item.messageId === messageId)
      : this.pendingQueue[0];
    if (!target) return;
    this.injectSimulatedServerMessage({
      schemaVersion: "1.0",
      type: "SERVER_ACK",
      messageId: createDeviceMessage({
        type: "PONG",
        deviceId: this.deviceId,
        connectionId: null,
        data: { timestamp: new Date().toISOString() },
      }).messageId,
      deviceId: this.deviceId,
      occurredAt: new Date().toISOString(),
      connectionId: null,
      data: {
        ackMessageId: target.messageId,
        status: "ACCEPTED",
        reasonCode: null,
      },
    });
  }

  clearLogs() {
    this.logs = [];
    this.emitSnapshot();
  }

  dispose() {
    this.disconnect();
  }

  private handleIncoming(message: ServerToDeviceMessage, simulated: boolean) {
    this.pushLog("IN", simulated, message);

    if (message.type === "SESSION_WELCOME") {
      this.connectionId = message.data.connectionId;
      this.bindingEpoch = message.data.bindingEpoch;
    } else if (message.type === "SERVER_ACK") {
      if (
        message.data.status === "ACCEPTED" ||
        message.data.status === "DUPLICATE"
      ) {
        this.pendingQueue = this.pendingQueue.filter(
          (item) => item.messageId !== message.data.ackMessageId,
        );
        this.persistPendingQueue();
      }
    } else if (message.type === "PING") {
      this.send("PONG", { timestamp: new Date().toISOString() });
    }

    this.emitSnapshot();
    this.callbacks.onServerMessage(message, simulated);
  }

  private transmit(message: DeviceToServerMessage): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.socket.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  private flushPendingQueue() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    for (const item of this.pendingQueue) {
      this.transmit(item);
    }
  }

  private startHeartbeat() {
    this.clearHeartbeat();
    if (typeof window === "undefined") return;
    this.heartbeatTimer = window.setInterval(() => {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.send("PING", { timestamp: new Date().toISOString() });
      }
    }, HEARTBEAT_MS);
  }

  private scheduleReconnect() {
    this.status = "reconnecting";
    this.reconnectAttempts += 1;
    const delay = Math.min(
      1000 * 2 ** (this.reconnectAttempts - 1),
      MAX_BACKOFF_MS,
    );
    this.emitSnapshot();
    if (typeof window === "undefined") return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose) this.connect();
    }, delay);
  }

  private clearHeartbeat() {
    if (this.heartbeatTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearTimers() {
    this.clearHeartbeat();
    if (this.reconnectTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private nextEventSeq(): number {
    this.eventSeq += 1;
    safeWriteStorage(seqStorageKey(this.deviceId), String(this.eventSeq));
    return this.eventSeq;
  }

  private loadPersistedState() {
    const rawSeq = safeReadStorage(seqStorageKey(this.deviceId));
    const parsedSeq = rawSeq ? Number.parseInt(rawSeq, 10) : 0;
    this.eventSeq = Number.isFinite(parsedSeq) && parsedSeq > 0 ? parsedSeq : 0;

    const rawQueue = safeReadStorage(queueStorageKey(this.deviceId));
    if (!rawQueue) {
      this.pendingQueue = [];
      return;
    }
    try {
      const parsed: unknown = JSON.parse(rawQueue);
      this.pendingQueue = Array.isArray(parsed)
        ? (parsed as DeviceToServerMessage[])
        : [];
    } catch {
      this.pendingQueue = [];
    }
  }

  private persistPendingQueue() {
    safeWriteStorage(
      queueStorageKey(this.deviceId),
      JSON.stringify(this.pendingQueue),
    );
  }

  private pushLog(
    direction: "IN" | "OUT",
    simulated: boolean,
    message: AnyWsMessage,
  ) {
    const entry: WsTrafficEntry = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      direction,
      simulated,
      type: message.type,
      messageId: message.messageId,
      timestamp: message.occurredAt,
      summary: summarizeMessage(message),
      payload: message,
    };
    this.logs = [entry, ...this.logs].slice(0, MAX_LOGS);
  }

  private safeBuildUrl(): string {
    try {
      return buildDeviceWsUrl(this.baseUrl, this.deviceId);
    } catch {
      return `${this.baseUrl}/ws/device/${this.deviceId}`;
    }
  }

  private emitSnapshot() {
    this.callbacks.onSnapshot?.(this.getSnapshot());
  }
}
