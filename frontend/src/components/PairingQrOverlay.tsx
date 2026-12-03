import { useEffect, useRef, useState } from "react";
import {
  formatCountdown,
  formatFingerprint,
  getBindingState,
  getPairingRemainingSeconds,
  getPairingState,
  type DemoState,
} from "../device/model";
import { encodeQrMatrix } from "../device/qrMatrix";

export interface PairingQrOverlayProps {
  state: DemoState;
  onRefresh: () => void;
  onCancel: () => void;
}

const QUIET_ZONE_MODULES = 4;
const MODULE_PX = 6;

export function PairingQrOverlay({
  state,
  onRefresh,
  onCancel,
}: PairingQrOverlayProps) {
  const binding = getBindingState(state);
  const pairing = getPairingState(state);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copied, setCopied] = useState<"payload" | "code" | null>(null);

  const isActive = pairing.phase === "PAIRING_ACTIVE";
  const isExpired = pairing.phase === "PAIRING_EXPIRED";

  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [isActive, pairing.expiresAt]);

  useEffect(() => {
    if (!isActive && !isExpired) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isActive, isExpired, onCancel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !isActive || !pairing.qrPayload) return;
    const qr = encodeQrMatrix(pairing.qrPayload);
    const totalModules = qr.size + QUIET_ZONE_MODULES * 2;
    const pxSize = totalModules * MODULE_PX;
    canvas.width = pxSize;
    canvas.height = pxSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Pure white quiet zone (>= 4 modules) + pure black modules per design spec.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, pxSize, pxSize);
    ctx.fillStyle = "#000000";
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect(
            (c + QUIET_ZONE_MODULES) * MODULE_PX,
            (r + QUIET_ZONE_MODULES) * MODULE_PX,
            MODULE_PX,
            MODULE_PX,
          );
        }
      }
    }
  }, [isActive, pairing.qrPayload]);

  if (!isActive && !isExpired) return null;

  const remaining = isActive ? getPairingRemainingSeconds(pairing, nowMs) : 0;
  const urgent = isActive && remaining <= 30;
  const fpDisplay = formatFingerprint(
    pairing.fingerprint ?? binding.deviceFingerprint,
  );

  const handleCopy = async (kind: "payload" | "code") => {
    const text = kind === "payload" ? pairing.qrPayload : pairing.shortCode;
    if (!text || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `medbox-qr-${binding.deviceId}-${fpDisplay}.png`;
    link.click();
  };

  return (
    <aside
      className={`pairing-overlay ${pairing.isRebind ? "is-rebind" : ""}`}
      role="dialog"
      aria-label="药盒动态特征配对二维码"
    >
      <div className="pairing-overlay-head">
        <div>
          <div className="pairing-badges">
            <span className="pairing-badge-demo">
              {pairing.source === "demo"
                ? "本地演示配对码"
                : "服务端动态配对码 · 跨浏览器可用"}
            </span>
            {pairing.isRebind && (
              <span className="pairing-badge-warn">重新配对 · 允许换绑</span>
            )}
          </div>
          <h2>{isExpired ? "配对二维码已过期" : "请使用管理端扫码核对"}</h2>
        </div>
        <button
          type="button"
          className="fill-close"
          onClick={onCancel}
          aria-label="退出配对并作废二维码"
        >
          退出配对
        </button>
      </div>

      {pairing.errorMessage && (
        <p className="pairing-rebind-alert" role="alert">
          {pairing.errorMessage}
        </p>
      )}

      {pairing.isRebind && (
        <p className="pairing-rebind-alert" role="note">
          当前药盒已绑定。管理端扫码确认换绑后，将递增绑定纪元并立即撤销旧授权会话。
        </p>
      )}

      <div className="pairing-overlay-body">
        <div className="pairing-qr-frame">
          {isActive && pairing.qrPayload ? (
            <canvas
              ref={canvasRef}
              className="pairing-qr-canvas"
              aria-label={`智能药盒 ${binding.deviceId} 配对二维码，特征码 ${fpDisplay}`}
            />
          ) : (
            <div className="pairing-qr-expired-box">
              <strong>已超时失效</strong>
              <span>180 秒配对窗口已结束</span>
            </div>
          )}
        </div>

        <div className="pairing-meta-col">
          <div className="pairing-fp-card">
            <span className="pairing-label">肉眼核对特征码</span>
            <strong className="pairing-fp-code">{fpDisplay}</strong>
            <span className="pairing-device-line">
              设备 {binding.deviceId} · {binding.deviceModel}（6 仓）
            </span>
          </div>

          <div className="pairing-timer-row">
            <div>
              <span className="pairing-label">短配对口令</span>
              <code className="pairing-short-code">
                {pairing.shortCode ?? "----"}
              </code>
            </div>
            <div className={`pairing-countdown ${urgent ? "is-urgent" : ""}`}>
              <span className="pairing-label">剩余时间</span>
              <strong>{isActive ? formatCountdown(remaining) : "00:00"}</strong>
            </div>
          </div>

          <div className="pairing-actions-row">
            <button
              type="button"
              className="fill-secondary"
              onClick={onRefresh}
            >
              刷新二维码
            </button>
            {isActive && (
              <>
                <button
                  type="button"
                  className="fill-secondary"
                  onClick={handleDownloadPng}
                >
                  保存 PNG
                </button>
                <button
                  type="button"
                  className="fill-secondary"
                  onClick={() => void handleCopy("code")}
                >
                  {copied === "code" ? "已复制口令" : "复制短口令"}
                </button>
                <button
                  type="button"
                  className="fill-secondary"
                  onClick={() => void handleCopy("payload")}
                >
                  {copied === "payload" ? "已复制载荷" : "复制载荷"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <p className="pairing-footnote">
        管理端须先完成账号登录并选定用药人，再扫码核对特征码 <code>{fpDisplay}</code>。
        本码不含用户令牌或设备 JWT；按盒端「← 返回」或 Esc 可随时作废。
      </p>
    </aside>
  );
}
