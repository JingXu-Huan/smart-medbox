import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PairingScanner } from "./components/PairingScanner";
import {
  ApiError, ContractError, cancelConfirmation, confirmPairing, getConfirmation, getContext,
  getCurrentBinding, login, logout, previewPairing,
  type BindingResult, type ConfirmationStatus, type CurrentBinding, type ManagementContext, type PairingPreview,
} from "./services/managementApi";
import { clearPending, readPending, writePending, type PendingConfirmation } from "./services/pendingConfirmation";
import "./management.css";

const SESSION_KEY = "smart-medbox-management-session";
const EXPIRY_KEY = "smart-medbox-management-expiry";

function readToken(): string {
  try { return sessionStorage.getItem(SESSION_KEY) ?? ""; } catch { return ""; }
}

function readExpiry(): string {
  try { return sessionStorage.getItem(EXPIRY_KEY) ?? ""; } catch { return ""; }
}

function storeToken(token: string, expiresAt = ""): void {
  try {
    if (token) {
      sessionStorage.setItem(SESSION_KEY, token);
      sessionStorage.setItem(EXPIRY_KEY, expiresAt);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(EXPIRY_KEY);
    }
  } catch { /* 当前标签页内仍可使用内存会话 */ }
}

function newRequestKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function conflictText(type: PairingPreview["conflictType"]): string {
  if (type === "PATIENT_HAS_DEVICE") return "该用药人已绑定其他药盒。";
  if (type === "DEVICE_BOUND_OTHER") return "这个药盒已绑定其他用药人。";
  if (type === "BOTH") return "该药盒和用药人均已有其他绑定。";
  return "";
}

export function ManagementApp() {
  const [token, setToken] = useState(readToken);
  const [expiresAt, setExpiresAt] = useState(readExpiry);
  const [context, setContext] = useState<ManagementContext | null>(null);
  const [loading, setLoading] = useState(Boolean(readToken()));
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [patientId, setPatientId] = useState("");
  const [pairingInput, setPairingInput] = useState("");
  const [preview, setPreview] = useState<PairingPreview | null>(null);
  const [confirmRebind, setConfirmRebind] = useState(false);
  const [result, setResult] = useState<BindingResult | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [currentBinding, setCurrentBinding] = useState<CurrentBinding | null>(null);
  const [bindingState, setBindingState] = useState<"loading" | "ready" | "error" | "unavailable">("unavailable");
  const [bindingSubject, setBindingSubject] = useState("");
  const [bindingRevision, setBindingRevision] = useState(0);
  const [pending, setPending] = useState<PendingConfirmation | null>(null);
  const [pendingActor, setPendingActor] = useState("");
  const [pendingError, setPendingError] = useState("");
  const keyRef = useRef("");
  const confirmationBusy = useRef(false);
  const sessionVersion = useRef(0);
  const patient = context?.patients.find((item) => item.patientId === patientId);
  const canBind = Boolean(patient && context?.permissions.includes("device.bind"));
  const displayedBindingState = !context?.permissions.includes("device.read") ? "unavailable"
    : bindingSubject === `${context.actorId}:${patientId}` ? bindingState : "loading";

  const resetPairing = useCallback(() => {
    setPreview(null);
    setConfirmRebind(false);
    setResult(null);
    keyRef.current = "";
  }, []);

  const clearSession = useCallback(() => {
    sessionVersion.current += 1;
    storeToken("");
    setToken("");
    setExpiresAt("");
    setContext(null);
    setPatientId("");
    setPairingInput("");
    setPassword("");
    setPending(null);
    setPendingActor("");
    setPendingError("");
    setCurrentBinding(null);
    setBindingState("unavailable");
    setBindingSubject("");
    setNotice("");
    resetPairing();
  }, [resetPairing]);

  const refreshContext = useCallback(async (currentToken: string, version: number) => {
    const next = await getContext(currentToken);
    if (sessionVersion.current !== version) return;
    setContext(next);
    setPatientId((previous) => next.patients.some((item) => item.patientId === previous) ? previous : "");
  }, []);

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    const version = ++sessionVersion.current;
    setLoading(true);
    void refreshContext(token, version).catch((cause: unknown) => {
      if (sessionVersion.current !== version) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearSession();
        setError("登录已失效，请重新登录。");
      } else {
        setContext(null);
        setError(cause instanceof ContractError
          ? "服务端尚未提供完整的角色、权限和用药人信息，暂时无法配对。"
          : "无法获取登录信息，请检查服务端连接。");
      }
    }).finally(() => {
      if (sessionVersion.current === version) setLoading(false);
    });
    return () => { sessionVersion.current += 1; };
  }, [token, refreshContext, clearSession]);

  useEffect(() => {
    if (!token || !expiresAt) return;
    const expiry = Date.parse(expiresAt);
    if (!Number.isFinite(expiry)) return;
    const remaining = expiry - Date.now();
    if (remaining <= 0) {
      clearSession();
      setError("登录已过期，请重新登录。");
      return;
    }
    const timer = window.setTimeout(() => {
      clearSession();
      setError("登录已过期，请重新登录。");
    }, Math.min(remaining, 2147483647));
    return () => window.clearTimeout(timer);
  }, [token, expiresAt, clearSession]);

  useEffect(() => {
    if (!context) return;
    try {
      setPending(readPending(context.actorId));
      setPendingError("");
    } catch {
      setPending(null);
      setPendingError("无法读取确认恢复记录，请检查浏览器存储后重试。");
    }
    setPendingActor(context.actorId);
  }, [context?.actorId]);

  useEffect(() => {
    let active = true;
    setCurrentBinding(null);
    setBindingSubject(`${context?.actorId}:${patientId}`);
    if (!token || !context || !patientId || !context.permissions.includes("device.read")) {
      setBindingState("unavailable");
      return () => { active = false; };
    }
    setBindingState("loading");
    void getCurrentBinding(token, patientId).then((binding) => {
      if (!active) return;
      setCurrentBinding(binding);
      setBindingState("ready");
    }).catch((cause: unknown) => {
      if (!active) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearSession();
        setError("登录已失效，请重新登录。");
      } else {
        setBindingState("error");
      }
    });
    return () => { active = false; };
  }, [token, context, patientId, bindingRevision, clearSession]);

  const handleError = async (cause: unknown) => {
    if (cause instanceof ApiError && cause.status === 401) {
      clearSession();
      setError("登录已失效，请重新登录。");
    } else if (cause instanceof ApiError && cause.status === 403) {
      resetPairing();
      setError("当前账号没有操作权限，或用药人授权已变化。");
      const version = sessionVersion.current;
      try {
        await refreshContext(token, version);
      } catch {
        if (sessionVersion.current === version) setContext(null);
      }
    } else if (cause instanceof ApiError && cause.status === 410) {
      resetPairing();
      setError("配对内容已过期或取消，请在药盒端重新开码。");
    } else if (cause instanceof ApiError && cause.status === 400) {
      setError("配对内容无效，请检查二维码或短口令。");
    } else if (cause instanceof ApiError && cause.status === 429) {
      setError("尝试次数过多，请稍后再试。");
    } else if (cause instanceof ApiError && cause.status === 409) {
      setPreview(null);
      setConfirmRebind(false);
      keyRef.current = "";
      setError("设备绑定状态已变化，请重新预检并核对。");
    } else if (cause instanceof ContractError) {
      setError("服务端返回的数据与配对约定不一致，请等待接口对齐。");
    } else {
      setError("请求未完成，请检查服务端连接或稍后重试。");
    }
  };

  const submitLogin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await login(username, password);
      setPassword("");
      storeToken(session.accessToken, session.expiresAt);
      setExpiresAt(session.expiresAt);
      setToken(session.accessToken);
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 401
        ? "账号或密码错误，请重试。"
        : "登录服务不可用，请检查服务端连接。");
    } finally { setBusy(false); }
  };

  const submitLogout = async () => {
    const previous = token;
    clearSession();
    setError("");
    try { await logout(previous); }
    catch { setError("已清除本页登录信息，但服务端退出未确认。"); }
  };

  const submitPreview = async (event: FormEvent) => {
    event.preventDefault();
    if (!canBind || !pairingInput.trim()) return;
    const version = sessionVersion.current;
    setBusy(true);
    setError("");
    resetPairing();
    try {
      const next = await previewPairing(token, patientId, pairingInput.trim());
      if (sessionVersion.current === version) setPreview(next);
    } catch (cause) { if (sessionVersion.current === version) await handleError(cause); }
    finally { setBusy(false); }
  };

  const submitConfirm = async () => {
    if (confirmationBusy.current || !canBind || !context || !preview || pending || pendingError || pendingActor !== context.actorId ||
        (preview.conflictType !== "NONE" && !confirmRebind)) return;
    confirmationBusy.current = true;
    const version = sessionVersion.current;
    setBusy(true);
    setError("");
    setNotice("");
    let attempt: PendingConfirmation;
    try {
      if (!keyRef.current) keyRef.current = newRequestKey();
      attempt = { actorId: context.actorId, patientId, deviceId: preview.deviceId, key: keyRef.current };
      writePending(attempt);
      setPending(attempt);
    } catch {
      setError("无法保存确认恢复信息，未发送绑定请求。请检查浏览器存储设置。");
      setBusy(false);
      confirmationBusy.current = false;
      return;
    }
    try {
      const next = await confirmPairing(token, patientId, pairingInput.trim(), confirmRebind, attempt.key, preview.deviceId);
      if (sessionVersion.current !== version) return;
      clearPending(attempt);
      setPending(null);
      setResult(next);
      setPreview(null);
      setPairingInput("");
      keyRef.current = "";
      setBindingRevision((revision) => revision + 1);
    } catch (cause) {
      if (sessionVersion.current !== version) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearSession();
        setError("登录已失效。重新登录后可查询本次绑定结果。");
      } else {
        setError("未能确认绑定结果。请查询处理状态，或安全取消未完成的请求。");
      }
    }
    finally { confirmationBusy.current = false; setBusy(false); }
  };

  const recoverConfirmation = async (cancel: boolean) => {
    if (confirmationBusy.current || !pending || !context || pending.actorId !== context.actorId) return;
    confirmationBusy.current = true;
    const attempt = pending;
    const version = sessionVersion.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const status: ConfirmationStatus = cancel
        ? await cancelConfirmation(token, attempt.patientId, attempt.key, attempt.deviceId)
        : await getConfirmation(token, attempt.patientId, attempt.key, attempt.deviceId);
      if (sessionVersion.current !== version) return;
      if (status.status === "SUCCEEDED" || status.status === "REJECTED" || status.status === "CANCELLED") {
        clearPending(attempt);
        setPending(null);
        resetPairing();
        setPairingInput("");
        if (status.status === "SUCCEEDED") {
          if (context.patients.some((item) => item.patientId === attempt.patientId)) {
            setPatientId(attempt.patientId);
            setResult(status.binding);
          }
          setBindingRevision((revision) => revision + 1);
          setNotice("服务端已确认本次绑定成功。");
        } else {
          setNotice(status.status === "CANCELLED" ? "服务端已安全取消本次确认。" : "服务端已拒绝本次确认，可重新配对。");
        }
      } else {
        setNotice(status.status === "PENDING" ? "服务端仍在处理，请稍后再查询。" : "服务端暂未查到确定结果，请稍后查询或请求安全取消。");
      }
    } catch (cause) {
      if (sessionVersion.current !== version) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearSession();
        setError("登录已失效。重新登录后可继续查询绑定结果。");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setError("当前无权查询本次结果；记录仍保留，请恢复本账号的授权或联系管理员。");
      } else {
        setError("无法确认处理结果，恢复记录仍保留。请检查服务端接口后重试。");
      }
    } finally { confirmationBusy.current = false; setBusy(false); }
  };

  const retryContext = async () => {
    const version = sessionVersion.current;
    setLoading(true);
    setError("");
    try { await refreshContext(token, version); }
    catch (cause) {
      if (cause instanceof ContractError) setError("服务端尚未提供完整的权限和用药人信息。");
      else await handleError(cause);
    } finally { setLoading(false); }
  };

  return <div className="pair-app">
    <header className="pair-header">
      <div className="pair-brand"><span aria-hidden="true">+</span><strong>智能药盒 <small>管理端</small></strong></div>
      <div className="pair-account">{context ? <><span>{context.displayName}（{context.roles.map((role) => role.displayName).join("、") || "无角色"}）</span><span>当前用药人：{patient?.displayName ?? "未选择"}</span><button type="button" onClick={() => void submitLogout()}>退出登录</button></> : <span>未登录</span>}</div>
    </header>
    <main className="pair-main" id="main">
      <div className="pair-heading"><span>设备管理</span><h1>{context ? "绑定药盒" : "登录管理端"}</h1><p>{context ? "选择用药人，核对药盒上的配对信息后确认绑定。" : "登录后可以选择用药人并管理设备。"}</p></div>
      {error && <div className="pair-alert" role="alert">{error}</div>}
      {notice && <div className="pair-notice" role="status">{notice}</div>}
      {loading ? <p role="status">正在获取登录信息…</p> : !token ? <section className="pair-card pair-login">
        <h2>账号登录</h2>
        <form onSubmit={(event) => void submitLogin(event)}>
          <label htmlFor="pair-username">账号</label>
          <input id="pair-username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
          <label htmlFor="pair-password">密码</label>
          <input id="pair-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button className="pair-primary" disabled={busy}>{busy ? "登录中…" : "登录"}</button>
        </form>
      </section> : !context ? <section className="pair-card">
        <h2>暂时无法读取账号信息</h2><p>配对需要服务端提供当前权限和可选用药人。</p>
        <div className="pair-actions"><button type="button" className="pair-primary" onClick={() => void retryContext()}>重新获取</button><button type="button" className="pair-secondary" onClick={() => void submitLogout()}>退出登录</button></div>
      </section> : <>
        <section className="pair-card">
          <span className="pair-step">第一步</span><h2>选择用药人</h2><p>只显示当前账号有权访问的用药人。</p>
          <label htmlFor="pair-patient">当前用药人</label>
          <select id="pair-patient" value={patientId} disabled={busy} onChange={(event) => {
            setPatientId(event.target.value); setPairingInput(""); setError(""); resetPairing();
          }}><option value="">请选择用药人</option>{context.patients.map((item) => <option key={item.patientId} value={item.patientId}>{item.displayName}（{item.relationship === "SELF" ? "本人" : "监护对象"}）</option>)}</select>
          {context.patients.length === 0 && <p>当前没有可选用药人。</p>}
        </section>
        {patient && <section className="pair-card">
          <h2>当前设备</h2>
          {displayedBindingState === "loading" ? <p role="status">正在查询设备绑定…</p> :
            displayedBindingState === "unavailable" ? <p>当前账号没有设备查看权限。</p> :
            displayedBindingState === "error" ? <><p>无法查询设备绑定，当前状态未知。</p><button type="button" className="pair-secondary" onClick={() => setBindingRevision((revision) => revision + 1)}>重新查询</button></> :
            currentBinding ? <><dl><dt>设备 ID</dt><dd>{currentBinding.deviceId}</dd><dt>绑定纪元</dt><dd>{currentBinding.bindingEpoch}</dd><dt>连接状态</dt><dd>{currentBinding.connectionStatus === "ONLINE" ? "在线" : currentBinding.connectionStatus === "OFFLINE" ? "离线" : "未知"}</dd></dl><button type="button" className="pair-secondary" onClick={() => setBindingRevision((revision) => revision + 1)}>刷新状态</button></> :
            <p>该用药人当前没有绑定设备。</p>}
        </section>}
        {pendingActor !== context.actorId ? <section className="pair-card"><p role="status">正在读取待确认请求…</p></section> :
          pendingError ? <section className="pair-card"><h2>无法恢复确认记录</h2><p>{pendingError}</p></section> :
          pending ? <section className="pair-card">
            <h2>绑定结果待确认</h2>
            <p>上次提交的结果尚不确定。请向服务端查询结果；在安全取消或确认完成前，不会发起新的绑定确认。</p>
            <dl><dt>设备 ID</dt><dd>{pending.deviceId}</dd><dt>目标用药人</dt><dd>{context.patients.find((item) => item.patientId === pending.patientId)?.displayName ?? "当前不可访问"}</dd></dl>
            <div className="pair-actions"><button type="button" className="pair-primary" disabled={busy} onClick={() => void recoverConfirmation(false)}>查询结果</button><button type="button" className="pair-secondary" disabled={busy} onClick={() => void recoverConfirmation(true)}>安全取消未完成请求</button></div>
          </section> :
          !context.permissions.includes("device.bind") ? <section className="pair-card"><h2>设备绑定</h2><p>当前账号没有设备绑定权限。</p></section> :
          !patient ? <section className="pair-card"><h2>设备绑定</h2><p>请先选择用药人。</p></section> :
          result ? <section className="pair-card">
            <span className="pair-step">已完成</span><h2>绑定已确认</h2><p>{patient.displayName}的设备绑定已由服务端确认。</p>
            <dl><dt>设备 ID</dt><dd>{result.deviceId}</dd><dt>绑定纪元</dt><dd>{result.bindingEpoch}</dd></dl>
            <p>设备是否已领取凭据并上线，请以设备连接状态为准。</p>
            <button type="button" className="pair-secondary" onClick={resetPairing}>继续绑定其他设备</button>
          </section> : <section className="pair-card">
            <span className="pair-step">第二步</span><h2>核对并绑定药盒</h2><p>在药盒端开启配对，然后扫码、上传二维码图片或输入短口令。</p>
            {!preview ? <>
              {!busy && <PairingScanner onRead={(value) => { setPairingInput(value); setError(""); }} />}
              <form onSubmit={(event) => void submitPreview(event)}>
                <label htmlFor="pair-input">配对内容或短口令</label>
                <textarea id="pair-input" rows={3} value={pairingInput} disabled={busy} onChange={(event) => { setPairingInput(event.target.value); setError(""); }} placeholder="粘贴药盒配对内容，或输入短口令" required />
                <button className="pair-primary" disabled={busy || !pairingInput.trim()}>{busy ? "正在核对…" : "预检设备"}</button>
              </form>
            </> : <div>
              <h3>请与药盒屏幕逐项核对</h3>
              <dl><dt>目标用药人</dt><dd>{patient.displayName}</dd><dt>设备 ID</dt><dd>{preview.deviceId}</dd><dt>设备型号</dt><dd>{preview.deviceModel}</dd><dt>设备特征码</dt><dd className="pair-fingerprint">{preview.fingerprint}</dd></dl>
              {preview.conflictType !== "NONE" && <div className="pair-warning"><strong>需要确认换绑或替换设备</strong><p>{conflictText(preview.conflictType)} 确认后现有绑定将被替换。</p><label><input type="checkbox" checked={confirmRebind} disabled={busy} onChange={(event) => setConfirmRebind(event.target.checked)} /> 我已核对并确认换绑或替换</label></div>}
              <div className="pair-actions">
                <button type="button" className="pair-primary" disabled={busy || (preview.conflictType !== "NONE" && !confirmRebind)} onClick={() => void submitConfirm()}>{busy ? "正在绑定…" : "确认绑定"}</button>
                <button type="button" className="pair-secondary" disabled={busy} onClick={() => { setPreview(null); setConfirmRebind(false); keyRef.current = ""; }}>返回修改</button>
              </div>
            </div>}
          </section>}
      </>}
    </main>
  </div>;
}
