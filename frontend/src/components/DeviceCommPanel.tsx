import { useEffect, useState } from "react";
import {
  formatFingerprint,
  formatWeight,
  getBindingState,
  getPairingState,
  getUnreadGuardianMessages,
  medicineCatalog,
  slotIds,
  slotWeightGrams,
  type DemoState,
  type SlotId,
} from "../device/model";
import type {
  DeviceFaultCode,
  GuardianMessageData,
} from "../protocol/websocket";
import type {
  DeviceWsConnectOptions,
  WsClientSnapshot,
} from "../services/deviceWebSocket";

type CommTab = "link" | "simulate" | "logs";

export interface DeviceCommPanelProps {
  state: DemoState;
  wsSnapshot: WsClientSnapshot;
  onClose: () => void;
  onConnect: (options: DeviceWsConnectOptions) => void;
  onDisconnect: () => void;
  onSendFullTelemetry: () => void;
  onSendDeviceStatus: () => void;
  onSendPlanProgress: () => void;
  onSimulatePlanSync: (variant: "initial" | "updated" | "paused") => void;
  onSimulateReminder: () => void;
  onSimulateGuardianMessage: (
    text: string,
    priority: GuardianMessageData["priority"],
  ) => void;
  onTriggerMissedDose: () => void;
  onToggleLocalPaused: (paused: boolean) => void;
  onToggleFault: (code: DeviceFaultCode, slot?: SlotId | null) => void;
  onMarkMessageRead: (guardianMessageId: string) => void;
  onAckNextPending: () => void;
  onClearLogs: () => void;
  onRequestPairingOpen: () => void;
  onSimulateBindConfirmed: () => void;
  onUnbindDevice: () => void;
}

const STATUS_LABELS: Record<WsClientSnapshot["status"], string> = {
  disconnected: "未连接（本地演示）",
  connecting: "正在连接服务端…",
  connected: "WebSocket 已连接",
  reconnecting: "连接中断，自动重连中…",
};

const FAULT_OPTIONS: readonly {
  code: DeviceFaultCode;
  label: string;
  slotScoped?: boolean;
}[] = [
  { code: "SCALE_SENSOR_FAULT", label: "称重异常", slotScoped: true },
  { code: "LID_STUCK", label: "仓盖卡阻", slotScoped: true },
  { code: "CLOCK_UNTRUSTED", label: "时钟异常" },
  { code: "LOW_BATTERY", label: "低电量" },
];

export function DeviceCommPanel(props: DeviceCommPanelProps) {
  const { state, wsSnapshot, onClose } = props;
  const [tab, setTab] = useState<CommTab>("link");
  const [baseUrl, setBaseUrl] = useState("");
  const [deviceId, setDeviceId] = useState(wsSnapshot.deviceId || "demo-box-01");
  const [token, setToken] = useState("");
  const [msgDraft, setMsgDraft] = useState(
    "妈，中午记得先吃点饭再吃2号仓的白色药片，晚上我过去看您。",
  );
  const [msgPriority, setMsgPriority] =
    useState<GuardianMessageData["priority"]>("NORMAL");
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isConnected = wsSnapshot.status === "connected";
  const isBusy =
    wsSnapshot.status === "connecting" || wsSnapshot.status === "reconnecting";
  const unreadCount = getUnreadGuardianMessages(state).length;
  const activeFaults = state.activeFaults ?? [];

  return (
    <aside
      className="comm-panel"
      role="dialog"
      aria-label="虚拟设备 WebSocket 通信与联调面板"
    >
      <div className="comm-header">
        <div>
          <h2>设备通信与联调</h2>
          <p className="comm-subtitle">
            <span
              className={`comm-dot comm-dot-${wsSnapshot.status}`}
              aria-hidden="true"
            />
            {STATUS_LABELS[wsSnapshot.status]}
          </p>
        </div>
        <button
          type="button"
          className="fill-close"
          onClick={onClose}
          aria-label="关闭通信面板"
        >
          关闭
        </button>
      </div>

      <div className="comm-tabs" role="tablist" aria-label="通信面板分区">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "link"}
          onClick={() => setTab("link")}
        >
          连接与遥测
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "simulate"}
          onClick={() => setTab("simulate")}
        >
          模拟联调
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "logs"}
          onClick={() => setTab("logs")}
        >
          报文 ({wsSnapshot.logs.length})
        </button>
      </div>

      {tab === "link" && (
        <div className="comm-body">
          <section className="comm-card">
            <h3>Spring Boot WebSocket 直连</h3>
            <label className="comm-label" htmlFor="ws-base-url">
              服务端地址
            </label>
            <input
              id="ws-base-url"
              className="comm-input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="留空走同源代理，或填 ws://192.168.x.x:8080"
            />
            <div className="comm-row-2">
              <div>
                <label className="comm-label" htmlFor="ws-device-id">
                  设备 ID
                </label>
                <input
                  id="ws-device-id"
                  className="comm-input"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  placeholder="demo-box-01"
                />
              </div>
              <div>
                <label className="comm-label" htmlFor="ws-ticket">
                  凭据票据（可选）
                </label>
                <input
                  id="ws-ticket"
                  className="comm-input"
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="留空免票据联调"
                />
              </div>
            </div>
            {wsSnapshot.lastError && (
              <p className="comm-error" role="alert">
                {wsSnapshot.lastError}
              </p>
            )}
            <div className="comm-actions">
              {isConnected || isBusy ? (
                <button
                  type="button"
                  className="fill-danger"
                  onClick={props.onDisconnect}
                >
                  断开连接
                </button>
              ) : (
                <button
                  type="button"
                  className="comm-primary"
                  onClick={() =>
                    props.onConnect({ baseUrl, deviceId, token })
                  }
                >
                  连接服务端
                </button>
              )}
              <button
                type="button"
                className="fill-secondary"
                onClick={props.onSendFullTelemetry}
              >
                上报六仓遥测
              </button>
            </div>
            <div className="comm-actions">
              <button
                type="button"
                className="fill-secondary"
                onClick={props.onSendDeviceStatus}
              >
                上报设备状态
              </button>
              <button
                type="button"
                className="fill-secondary"
                onClick={props.onSendPlanProgress}
              >
                上报计划进度
              </button>
            </div>
          </section>

          <section className="comm-card">
            <div className="comm-card-head">
              <h3>六仓数量与称重快照</h3>
              <span className="comm-meta">纪元 #{wsSnapshot.bindingEpoch}</span>
            </div>
            <div className="comm-slot-table">
              {slotIds.map((id) => {
                const slot = state.slots[id];
                const med = slot.medicine
                  ? medicineCatalog[slot.medicine].name
                  : "空仓";
                return (
                  <div
                    key={id}
                    className={`comm-slot-row ${state.selected === id ? "is-selected" : ""}`}
                  >
                    <strong>{id}号</strong>
                    <span>{med}</span>
                    <span>{slot.pills.length} 粒</span>
                    <span>{formatWeight(slotWeightGrams(slot))}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="comm-card">
            <div className="comm-card-head">
              <h3>待入账事件队列（需 SERVER_ACK）</h3>
              <span className="comm-meta">{wsSnapshot.pendingCount} 条</span>
            </div>
            {wsSnapshot.pendingCount === 0 ? (
              <p className="comm-empty">当前无待同步上行事实事件。</p>
            ) : (
              <>
                <ul className="comm-queue-list">
                  {wsSnapshot.pendingMessages.slice(0, 5).map((item) => (
                    <li key={item.messageId}>
                      <code>#{item.eventSeq}</code>
                      <span>{item.type}</span>
                      <small>{item.messageId.slice(0, 8)}</small>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="fill-secondary comm-full"
                  onClick={props.onAckNextPending}
                >
                  模拟收到首条 SERVER_ACK（出队测试）
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {tab === "simulate" && (
        <div className="comm-body">
          <p className="comm-note">
            以下按钮在本地按真实 WebSocket 下行帧格式注入消息，便于服务端未启动时验证虚拟设备交互闭环。
          </p>

          <section className="comm-card">
            <h3>1. 服务端下行：用药计划与变更</h3>
            <div className="comm-actions-3">
              <button
                type="button"
                className="fill-secondary"
                onClick={() => props.onSimulatePlanSync("initial")}
              >
                下发初始计划
              </button>
              <button
                type="button"
                className="fill-secondary"
                onClick={() => props.onSimulatePlanSync("updated")}
              >
                下发计划变更
              </button>
              <button
                type="button"
                className="fill-secondary"
                onClick={() => props.onSimulatePlanSync("paused")}
              >
                暂停计划
              </button>
            </div>
          </section>

          <section className="comm-card">
            <h3>2. 服务端下行：用药提醒 &amp; 漏药验证</h3>
            <div className="comm-actions">
              <button
                type="button"
                className="comm-primary"
                onClick={props.onSimulateReminder}
              >
                触发用药提醒
              </button>
              <button
                type="button"
                className="fill-danger"
                onClick={props.onTriggerMissedDose}
              >
                触发漏药事件
              </button>
            </div>
            <p className="comm-hint">
              提醒后请先点击仓内药粒取出，再按盒端「✓ 确认」键，才会发送{" "}
              <code>INTAKE_CONFIRMED</code>。
            </p>
          </section>

          <section className="comm-card">
            <div className="comm-card-head">
              <h3>3. 服务端下行：监护人留言</h3>
              <span className="comm-meta">未读 {unreadCount}</span>
            </div>
            <textarea
              className="comm-textarea"
              rows={2}
              value={msgDraft}
              onChange={(e) => setMsgDraft(e.target.value)}
              aria-label="模拟监护人留言内容"
            />
            <div className="comm-actions">
              <select
                className="comm-select"
                value={msgPriority}
                onChange={(e) =>
                  setMsgPriority(
                    e.target.value as GuardianMessageData["priority"],
                  )
                }
                aria-label="留言优先级"
              >
                <option value="NORMAL">常规留言</option>
                <option value="URGENT">紧急置顶</option>
              </select>
              <button
                type="button"
                className="comm-primary"
                disabled={!msgDraft.trim()}
                onClick={() =>
                  props.onSimulateGuardianMessage(msgDraft.trim(), msgPriority)
                }
              >
                推送留言到药盒
              </button>
            </div>
            {(state.guardianMessages?.length ?? 0) > 0 && (
              <ul className="comm-msg-list">
                {(state.guardianMessages ?? []).slice(0, 4).map((msg) => (
                  <li key={msg.guardianMessageId} className={msg.read ? "is-read" : ""}>
                    <div>
                      <strong>{msg.senderName}</strong>
                      <p>{msg.textContent}</p>
                    </div>
                    {!msg.read ? (
                      <button
                        type="button"
                        className="comm-mini-btn"
                        onClick={() =>
                          props.onMarkMessageRead(msg.guardianMessageId)
                        }
                      >
                        已读
                      </button>
                    ) : (
                      <span className="comm-read-tag">已读</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="comm-card">
            <h3>4. 设备状态与故障仿真</h3>
            <div className="comm-fault-grid">
              <button
                type="button"
                className={`comm-chip-btn ${state.localPaused ? "is-active" : ""}`}
                onClick={() => props.onToggleLocalPaused(!state.localPaused)}
              >
                {state.localPaused ? "解除本地暂停" : "盒端本地暂停"}
              </button>
              {FAULT_OPTIONS.map((item) => {
                const slot = item.slotScoped ? state.selected : null;
                const active = activeFaults.some(
                  (f) => f.code === item.code && f.slot === slot,
                );
                return (
                  <button
                    key={item.code}
                    type="button"
                    className={`comm-chip-btn ${active ? "is-fault" : ""}`}
                    onClick={() => props.onToggleFault(item.code, slot)}
                  >
                    {item.slotScoped ? `${state.selected}仓` : ""}
                    {item.label}
                    {active ? " · 恢复" : ""}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="comm-card">
            <div className="comm-card-head">
              <h3>5. 扫码配对与绑定态仿真</h3>
              <span className="comm-meta">
                {getBindingState(state).status === "UNBOUND"
                  ? "未绑定"
                  : `纪元 #${getBindingState(state).bindingEpoch ?? 1}`}{" "}
                · {formatFingerprint(getBindingState(state).deviceFingerprint)}
              </span>
            </div>
            <div className="comm-actions-3">
              <button
                type="button"
                className="fill-secondary"
                onClick={props.onUnbindDevice}
              >
                切至未绑定态
              </button>
              <button
                type="button"
                className="comm-primary"
                onClick={props.onRequestPairingOpen}
              >
                {getPairingState(state).phase === "IDLE"
                  ? "触发配对确认"
                  : "重开配对确认"}
              </button>
              <button
                type="button"
                className="fill-secondary"
                onClick={props.onSimulateBindConfirmed}
              >
                模拟绑定成功
              </button>
            </div>
            <p className="comm-hint">
              未绑定态下可直接点击 3D 彩屏或按盒端「✓ 确认」键进入配对准备；模拟绑定成功将触发六仓暖白齐亮 1 秒与双声上行提示音。
            </p>
          </section>
        </div>
      )}

      {tab === "logs" && (
        <div className="comm-body">
          <div className="comm-card-head">
            <span className="comm-meta">
              最近 {wsSnapshot.logs.length} 条 WebSocket 帧（点击展开 JSON）
            </span>
            <button
              type="button"
              className="text-button"
              onClick={props.onClearLogs}
            >
              清空
            </button>
          </div>
          {wsSnapshot.logs.length === 0 ? (
            <p className="comm-empty">
              暂无通信报文。操作药仓或使用“模拟联调”即可实时观察上下行数据结构。
            </p>
          ) : (
            <div className="comm-log-list">
              {wsSnapshot.logs.map((entry) => {
                const open = expandedLogId === entry.id;
                return (
                  <div key={entry.id} className="comm-log-item">
                    <button
                      type="button"
                      className="comm-log-head"
                      onClick={() =>
                        setExpandedLogId(open ? null : entry.id)
                      }
                    >
                      <span
                        className={`comm-dir comm-dir-${entry.direction.toLowerCase()}`}
                      >
                        {entry.direction === "IN" ? "↓ 下行" : "↑ 上行"}
                      </span>
                      <code>{entry.type}</code>
                      {entry.simulated && (
                        <span className="comm-sim-tag">模拟</span>
                      )}
                      <span className="comm-log-summary">{entry.summary}</span>
                    </button>
                    {open && (
                      <pre className="comm-json">
                        {JSON.stringify(entry.payload, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
