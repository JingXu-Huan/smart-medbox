import { useCallback, useState } from "react";
import { useDeviceRuntime } from "./device/useDeviceRuntime";
import { MedboxScene, type ViewRequest } from "./components/MedboxScene";
import { SlotFillPanel } from "./components/SlotFillPanel";
import { DeviceCommPanel } from "./components/DeviceCommPanel";
import { PairingQrOverlay } from "./components/PairingQrOverlay";
import {
  describeSlot,
  formatFingerprint,
  formatWeight,
  getBindingState,
  getPairingState,
  getUnreadGuardianMessages,
  medicineCatalog,
  type FeedbackCue,
} from "./device/model";

export function App() {
  const [view, setView] = useState<"model" | "concept">("model");
  const [soundOn, setSoundOn] = useState(true);
  const [viewRequest, setViewRequest] = useState<ViewRequest>({ view: "front", revision: 0 });
  const inspect = (view: ViewRequest["view"]) =>
    setViewRequest((previous) => ({ view, revision: previous.revision + 1 }));
  const [fillOpen, setFillOpen] = useState(false);
  const [commOpen, setCommOpen] = useState(false);
  const [audioSignal, setAudioSignal] = useState<{
    id: number;
    cues: readonly FeedbackCue[];
  } | null>(null);

  const handleAudioCues = useCallback((cues: readonly FeedbackCue[]) => {
    setAudioSignal({ id: Date.now() + Math.random(), cues });
  }, []);

  const runtime = useDeviceRuntime({
    soundEnabled: soundOn,
    refillPanelOpen: fillOpen,
    onAudioCues: handleAudioCues,
  });

  const { state, dispatch, wsSnapshot } = runtime;
  const binding = getBindingState(state);
  const pairing = getPairingState(state);
  const holdingInfo =
    state.holding !== null ? medicineCatalog[state.holding] : null;
  const unreadMessages = getUnreadGuardianMessages(state);
  const latestUnread = unreadMessages[0] ?? null;
  const wsStatusLabel =
    wsSnapshot.status === "connected"
      ? "WS 在线"
      : wsSnapshot.status === "connecting" || wsSnapshot.status === "reconnecting"
        ? "WS 连接中"
        : "本地演示";
  const pairingOpen =
    pairing.phase === "CONFIRM_OPEN" ||
    pairing.phase === "PAIRING_ACTIVE" ||
    pairing.phase === "PAIRING_EXPIRED";

  const handleScreenClick = useCallback(() => {
    if (pairing.phase === "PAIRING_ACTIVE") {
      setFillOpen(false);
      return;
    }
    if (pairing.phase === "PAIRING_EXPIRED") {
      runtime.confirmStartPairing();
      return;
    }
    if (pairing.phase === "CONFIRM_OPEN" || pairing.phase === "BIND_CELEBRATING") {
      return;
    }
    if (binding.status === "UNBOUND") {
      setFillOpen(false);
      runtime.requestPairingOpen();
      return;
    }
    setFillOpen((open) => !open);
  }, [binding.status, pairing.phase, runtime]);

  return (
    <div className="app">
      <main id="main">
        <section className="visual" data-view={view} aria-label="药盒预览">
          <div className="view-switch" role="group" aria-label="预览方式">
            <button
              aria-pressed={view === "model"}
              onClick={() => setView("model")}
            >
              3D 交互
            </button>
            <button
              aria-pressed={view === "concept"}
              onClick={() => {
                setView("concept");
                setFillOpen(false);
                setCommOpen(false);
              }}
            >
              外观参考
            </button>
          </div>
          {view === "model" && (
            <div className="top-controls" role="group" aria-label="设备控制与通信">
              <button
                className={`comm-toggle ${binding.status === "UNBOUND" ? "is-unbound" : ""}`}
                aria-pressed={pairingOpen}
                onClick={() => {
                  setFillOpen(false);
                  if (pairingOpen) {
                    runtime.cancelPairing();
                  } else {
                    runtime.requestPairingOpen();
                  }
                }}
              >
                <span
                  className={`comm-dot ${binding.status === "UNBOUND" ? "comm-dot-unbound" : "comm-dot-connected"}`}
                  aria-hidden="true"
                />
                <span>
                  {pairing.phase === "PAIRING_ACTIVE"
                    ? "配对中"
                    : binding.status === "UNBOUND"
                      ? "未绑定 · 扫码配对"
                      : "扫码配对"}
                </span>
              </button>
              <button
                className="comm-toggle"
                aria-pressed={commOpen}
                onClick={() => setCommOpen((open) => !open)}
              >
                <span
                  className={`comm-dot comm-dot-${wsSnapshot.status}`}
                  aria-hidden="true"
                />
                <span>{wsStatusLabel} · 通信</span>
                {wsSnapshot.pendingCount > 0 && (
                  <span className="comm-pill" title="待服务端入账事件数">
                    {wsSnapshot.pendingCount}
                  </span>
                )}
              </button>
              <button className="sound-toggle" type="button" onClick={() => inspect("bottom")}>查看底部</button>
              <button className="sound-toggle" type="button" onClick={() => inspect("front")}>回到正面</button>
              <button
                className="sound-toggle"
                aria-pressed={soundOn}
                onClick={() => setSoundOn((on) => !on)}
              >
                {soundOn ? "提示音 · 开" : "提示音 · 关"}
              </button>
            </div>
          )}
          {view === "model" && latestUnread && (
            <div
              className={`guardian-banner ${latestUnread.priority === "URGENT" ? "is-urgent" : ""}`}
              role="status"
              aria-live="polite"
            >
              <div className="guardian-banner-copy">
                <strong>
                  {latestUnread.priority === "URGENT" ? "紧急留言 · " : "监护人留言 · "}
                  {latestUnread.senderName}
                </strong>
                <p>{latestUnread.textContent ?? "收到一条语音留言"}</p>
              </div>
              <button
                type="button"
                className="guardian-banner-ack"
                onClick={() =>
                  runtime.markMessageRead(latestUnread.guardianMessageId)
                }
              >
                知道了
              </button>
            </div>
          )}
          {view === "model" ? (
            <>
              <MedboxScene
                state={state}
                onAction={dispatch}
                onScreenClick={handleScreenClick}
                soundOn={soundOn}
                audioSignal={audioSignal}
                viewRequest={viewRequest}
              />
              {(pairing.phase === "PAIRING_ACTIVE" ||
                pairing.phase === "PAIRING_EXPIRED") && (
                <PairingQrOverlay
                  state={state}
                  onRefresh={runtime.confirmStartPairing}
                  onCancel={runtime.cancelPairing}
                />
              )}
              {fillOpen && binding.status === "BOUND" && pairing.phase === "IDLE" && (
                <SlotFillPanel
                  state={state}
                  onAction={dispatch}
                  onClose={() => setFillOpen(false)}
                />
              )}
              {commOpen && (
                <DeviceCommPanel
                  state={state}
                  wsSnapshot={wsSnapshot}
                  onClose={() => setCommOpen(false)}
                  onConnect={runtime.connectWs}
                  onDisconnect={runtime.disconnectWs}
                  onSendFullTelemetry={runtime.sendFullTelemetry}
                  onSendDeviceStatus={runtime.sendDeviceStatus}
                  onSendPlanProgress={runtime.sendPlanProgress}
                  onSimulatePlanSync={runtime.simulatePlanSync}
                  onSimulateReminder={() => runtime.simulateReminder()}
                  onSimulateGuardianMessage={runtime.simulateGuardianMessage}
                  onTriggerMissedDose={() => runtime.triggerMissedDoseNow()}
                  onToggleLocalPaused={(paused) =>
                    dispatch({ type: "setLocalPaused", paused })
                  }
                  onToggleFault={runtime.toggleFault}
                  onMarkMessageRead={runtime.markMessageRead}
                  onAckNextPending={runtime.ackNextPendingLocally}
                  onClearLogs={runtime.clearLogs}
                  onRequestPairingOpen={() => {
                    setFillOpen(false);
                    runtime.requestPairingOpen();
                  }}
                  onSimulateBindConfirmed={() => runtime.simulateBindConfirmed()}
                  onUnbindDevice={() => {
                    setFillOpen(false);
                    runtime.unbindDevice();
                  }}
                />
              )}
            </>
          ) : (
            <figure>
              <img
                src="/medbox-concept.png"
                alt="六仓药盒概念效果图：两行三列，2号仓打开，配浅杏彩屏和四个按键"
              />
              <figcaption>产品概念效果图 · 外观设计参考</figcaption>
            </figure>
          )}
          <p className="visual-hint" id="scene-instructions">
            {view === "model"
              ? pairing.phase === "CONFIRM_OPEN"
                ? pairing.isRebind
                  ? "重新配对将允许管理端换绑：请按盒端「✓ 确认」生成二维码，或按「← 返回」取消"
                  : "开启 180 秒扫码配对：请按盒端「✓ 确认」生成二维码，或按「← 返回」取消"
                : pairing.phase === "PAIRING_ACTIVE"
                  ? `等待管理端扫码 · 特征码 ${formatFingerprint(pairing.fingerprint ?? binding.deviceFingerprint)} · 按盒端「← 返回」或 Esc 退出配对`
                  : pairing.phase === "PAIRING_EXPIRED"
                    ? "配对二维码已超时：按盒端「✓ 确认」刷新新码，或按「← 返回」退出"
                    : pairing.phase === "BIND_CELEBRATING"
                      ? `绑定成功（纪元 #${binding.bindingEpoch ?? 1}）· 六仓导光灯带已反馈`
                      : binding.status === "UNBOUND"
                        ? "设备未绑定 · 点击 3D 彩屏或按盒端「✓ 确认」键开启 180 秒扫码配对"
                        : holdingInfo
                          ? `已拾取 ${holdingInfo.name}（${formatWeight(holdingInfo.weightGrams)}）· 点击已打开的药仓放入 · 再点托盘或按 Esc 取消`
                          : state.activeReminder
                            ? `用药提醒：请取出 ${state.activeReminder.slot} 号仓计划药量后，按盒端「✓ 确认」键完成上报`
                            : "点击仓盖开合 · 点击屏幕配药 · 点击右侧托盘拾取放入 · 拖动旋转"
              : "按提供的原始效果图展示"}
          </p>
          <p className="sr-only" id="scene-keyboard">
            键盘：1至6选择药仓，空格开合当前仓，上下方向键切换仓位，Q/W/E/R/T/Y拾取托盘药物，P放入当前打开仓，Backspace取出一粒，Enter确认，Escape取消拾取或返回。
          </p>
          <p className="sr-only" role="status">
            {describeSlot(state)}。{state.notice}
          </p>
        </section>
      </main>
    </div>
  );
}
