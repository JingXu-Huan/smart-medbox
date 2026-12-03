import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { PairingScanner } from "./components/PairingScanner";
import { MedicationPlanForm, type MedicationPlanGroup } from "./components/MedicationPlanForm";
import { SwipeableEventRow, type SwipeEventItem } from "./components/SwipeableEventRow";
import {
  ApiError, ContractError, cancelConfirmation, confirmPairing, getConfirmation, getContext,
  getCurrentBinding, login, logout, previewPairing,
  type BindingResult, type ConfirmationStatus, type CurrentBinding, type ManagementContext, type PairingPreview,
} from "./services/managementApi";
import { clearPending, readPending, writePending, type PendingConfirmation } from "./services/pendingConfirmation";
import "./management.css";

const SESSION_KEY = "smart-medbox-management-session";
const EXPIRY_KEY = "smart-medbox-management-expiry";
const DEFAULT_PATIENT_PREFIX = "smart-medbox-default-patient:";
const AVATAR_PREFIX = "smart-medbox-avatar:";

type ActiveView = "today" | "browse" | "plans" | "charts" | "device";

const VIEW_LABELS: Record<ActiveView, string> = {
  today: "今日",
  browse: "浏览",
  plans: "计划与提醒",
  charts: "健康图表",
  device: "我的药盒",
};

const TOTAL_DAILY_DOSES = 4;

const INITIAL_EVENTS: SwipeEventItem[] = [
  {
    id: "e1",
    slot: 2,
    level: "warn",
    title: "2 号仓 · 开盖未确认",
    detail: "12:36 二甲双胍缓释片已开盖，尚未按键确认",
    countsAsDose: true,
  },
  {
    id: "e2",
    slot: 4,
    level: "info",
    title: "4 号仓 · 余量偏低",
    detail: "阿托伐他汀钙片估算仅剩 6 粒，建议及时补药",
  },
];

const INITIAL_PLANS: MedicationPlanGroup[] = [
  {
    id: "plan-chronic",
    planName: "慢病日常管理方案",
    reminderMode: "灯光 + 声音",
    enabled: true,
    medications: [
      {
        id: "p1", name: "氨氯地平片", strength: "5mg", dose: { quantity: "1", unit: "片" },
        route: "口服", frequencyText: "每日 1 次", timesPerDay: 1, times: ["08:00"],
        startDate: "2026-12-01", endDate: "2026-12-31", slot: 1, instructions: "早餐后温水送服",
      },
      {
        id: "p2", name: "二甲双胍缓释片", strength: "500mg", dose: { quantity: "1", unit: "片" },
        route: "口服", frequencyText: "每日 2 次", timesPerDay: 2, times: ["08:00", "19:00"],
        startDate: "2026-12-01", endDate: "2026-12-31", slot: 2, instructions: "随餐整片吞服",
      },
      {
        id: "p3", name: "阿托伐他汀钙片", strength: "20mg", dose: { quantity: "1", unit: "片" },
        route: "口服", frequencyText: "每日 1 次", timesPerDay: 1, times: ["21:30"],
        startDate: "2026-12-01", endDate: "2026-12-31", slot: 4, instructions: "睡前服用",
      },
    ],
  },
];

const WEEK_ADHERENCE = [
  { day: "一", rate: 100 },
  { day: "二", rate: 100 },
  { day: "三", rate: 75 },
  { day: "四", rate: 100 },
  { day: "五", rate: 100 },
  { day: "六", rate: 80 },
  { day: "日", rate: 100 },
];

const MONTH_ADHERENCE = [
  { day: "第1周", rate: 86 },
  { day: "第2周", rate: 92 },
  { day: "第3周", rate: 82 },
  { day: "第4周", rate: 96 },
  { day: "近7日", rate: 93 },
  { day: "早间", rate: 100 },
  { day: "晚间", rate: 88 },
];

const SLOT_INVENTORY = [
  { slot: 1, name: "氨氯地平片", remain: 18, max: 30 },
  { slot: 2, name: "二甲双胍", remain: 14, max: 30 },
  { slot: 3, name: "备用空仓", remain: 0, max: 30 },
  { slot: 4, name: "阿托伐他汀", remain: 6, max: 30 },
  { slot: 5, name: "维生素 D3", remain: 22, max: 30 },
  { slot: 6, name: "备用空仓", remain: 0, max: 30 },
];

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

function readLockedPatient(actorId: string): string {
  try { return localStorage.getItem(DEFAULT_PATIENT_PREFIX + actorId) ?? ""; } catch { return ""; }
}

function saveLockedPatient(actorId: string, patientId: string): void {
  try { localStorage.setItem(DEFAULT_PATIENT_PREFIX + actorId, patientId); } catch { /* ignore */ }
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
  if (type === "PATIENT_HAS_DEVICE") return "当前用药人已绑定另一台药盒。";
  if (type === "DEVICE_BOUND_OTHER") return "这台药盒目前已关联其他用药人。";
  if (type === "BOTH") return "这台药盒和当前用药人均已有其他关联。";
  return "";
}

function readAvatar(actorId: string): string {
  try { return localStorage.getItem(AVATAR_PREFIX + actorId) ?? ""; } catch { return ""; }
}

function saveAvatar(actorId: string, dataUrl: string): void {
  try {
    if (dataUrl) localStorage.setItem(AVATAR_PREFIX + actorId, dataUrl);
    else localStorage.removeItem(AVATAR_PREFIX + actorId);
  } catch { /* ignore */ }
}

function DefaultAvatarIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="8.2" r="4.2" />
      <path d="M4.5 20.5c.6-4.1 3.7-6.5 7.5-6.5s6.9 2.4 7.5 6.5" />
    </svg>
  );
}

function todayString(): string {
  const now = new Date();
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`;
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
  const [activeTab, setActiveTab] = useState<ActiveView>("today");
  const [navStack, setNavStack] = useState<ActiveView[]>([]);
  const [navDirection, setNavDirection] = useState<"tab" | "forward" | "back">("tab");
  const [showRebindForm, setShowRebindForm] = useState(false);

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

  // Interactive preview states for Today / Plans / Charts tabs
  const [events, setEvents] = useState<SwipeEventItem[]>(INITIAL_EVENTS);
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [confirmedDoses, setConfirmedDoses] = useState(1);
  const [plans, setPlans] = useState<MedicationPlanGroup[]>(INITIAL_PLANS);
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [lightReminder, setLightReminder] = useState(true);
  const [soundReminder, setSoundReminder] = useState(true);
  const [chartRange, setChartRange] = useState<"7d" | "30d">("7d");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [dragProgress, setDragProgress] = useState<number | null>(null);

  const keyRef = useRef("");
  const confirmationBusy = useRef(false);
  const sessionVersion = useRef(0);
  const capsuleRef = useRef<HTMLDivElement>(null);
  const capsuleDrag = useRef<{
    pointerId: number;
    startX: number;
    startProgress: number;
    travel: number;
    moved: boolean;
    lastProgress: number;
  } | null>(null);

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
    setActiveTab("today");
    setNavStack([]);
    setShowRebindForm(false);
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
    setPatientId((previous) => {
      if (next.patients.some((item) => item.patientId === previous)) return previous;
      const locked = readLockedPatient(next.actorId);
      if (locked && next.patients.some((item) => item.patientId === locked)) return locked;
      const selfPatient = next.patients.find((item) => item.relationship === "SELF");
      return selfPatient?.patientId ?? next.patients[0]?.patientId ?? "";
    });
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
          ? "服务端尚未提供完整的角色、权限和用药人信息。"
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
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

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
    setAvatarUrl(readAvatar(context.actorId));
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
      if (binding) {
        // 药盒已绑定时固化默认用药人，且默认收起绑定表单
        saveLockedPatient(context.actorId, patientId);
        setShowRebindForm(false);
      }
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
      setError("当前账号没有操作权限，或授权已变化。");
      const version = sessionVersion.current;
      try {
        await refreshContext(token, version);
      } catch {
        if (sessionVersion.current === version) setContext(null);
      }
    } else if (cause instanceof ApiError && cause.status === 410) {
      resetPairing();
      setError("配对码已过期或已取消，请在药盒端重新生成。");
    } else if (cause instanceof ApiError && cause.status === 400) {
      setError("配对内容无效，请检查二维码或短口令。");
    } else if (cause instanceof ApiError && cause.status === 429) {
      setError("尝试次数过多，请稍后再试。");
    } else if (cause instanceof ApiError && cause.status === 409) {
      setPreview(null);
      setConfirmRebind(false);
      keyRef.current = "";
      setError("设备绑定状态已变化，请重新核对。");
    } else if (cause instanceof ContractError) {
      setError("服务端返回的数据与配对约定不一致，请稍后重试。");
    } else {
      setError("请求未完成，请检查网络连接后重试。");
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
      setError("无法保存确认恢复信息，未发送绑定请求。");
      setBusy(false);
      confirmationBusy.current = false;
      return;
    }
    try {
      const next = await confirmPairing(token, patientId, pairingInput.trim(), confirmRebind, attempt.key, preview.deviceId);
      if (sessionVersion.current !== version) return;
      clearPending(attempt);
      setPending(null);
      saveLockedPatient(context.actorId, patientId);
      setResult(next);
      setPreview(null);
      setPairingInput("");
      setShowRebindForm(false);
      keyRef.current = "";
      setBindingRevision((revision) => revision + 1);
      setNotice("药盒绑定成功，已自动关联为默认用药人。");
    } catch (cause) {
      if (sessionVersion.current !== version) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearSession();
        setError("登录已失效。重新登录后可继续查询本次绑定结果。");
      } else {
        setError("未能确认绑定结果，请前往「药盒」页查询处理状态或安全取消。");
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
            saveLockedPatient(context.actorId, attempt.patientId);
            setResult(status.binding);
          }
          setShowRebindForm(false);
          setBindingRevision((revision) => revision + 1);
          setNotice("服务端已确认本次绑定成功。");
        } else {
          setNotice(status.status === "CANCELLED" ? "已安全取消本次确认。" : "服务端已拒绝本次确认，可重新配对。");
        }
      } else {
        setNotice(status.status === "PENDING" ? "服务端仍在处理，请稍后再查询。" : "暂未查到确定结果，请稍后查询或安全取消。");
      }
    } catch (cause) {
      if (sessionVersion.current !== version) return;
      if (cause instanceof ApiError && cause.status === 401) {
        clearSession();
        setError("登录已失效。重新登录后可继续查询绑定结果。");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setError("当前无权查询本次结果；记录仍保留，请联系管理员。");
      } else {
        setError("无法确认处理结果，恢复记录仍保留，请稍后重试。");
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

  // Top-right compact device pill helper
  const deviceStatusPill = () => {
    if (displayedBindingState === "loading") {
      return { dot: "is-unknown", label: "同步中" };
    }
    if (!currentBinding) {
      return { dot: "is-unbound", label: "未绑定药盒" };
    }
    if (currentBinding.connectionStatus === "ONLINE") {
      return { dot: "is-online", label: currentBinding.deviceId };
    }
    if (currentBinding.connectionStatus === "OFFLINE") {
      return { dot: "is-offline", label: `${currentBinding.deviceId} · 离线` };
    }
    return { dot: "is-unknown", label: currentBinding.deviceId };
  };

  const progressRatio = confirmedDoses / TOTAL_DAILY_DOSES;
  const ringCircumference = 2 * Math.PI * 31;
  const pillStatus = deviceStatusPill();

  const resolveEvent = (item: SwipeEventItem) => {
    setOpenSwipeId(null);
    setEvents((prev) => prev.filter((e) => e.id !== item.id));
    if (item.countsAsDose) {
      setConfirmedDoses((count) => Math.min(TOTAL_DAILY_DOSES, count + 1));
    }
    setNotice(`已标记「${item.title}」为已解决`);
  };

  const snoozeEvent = (item: SwipeEventItem) => {
    setOpenSwipeId(null);
    setEvents((prev) => prev.filter((e) => e.id !== item.id));
    setNotice(`已暂缓「${item.title}」，30 分钟后再次提醒`);
  };

  const openRootTab = (tab: "today" | "browse") => {
    setProfileMenuOpen(false);
    setNavDirection("tab");
    setNavStack([]);
    setActiveTab(tab);
  };

  const openSubView = (target: "plans" | "charts" | "device") => {
    setProfileMenuOpen(false);
    if (target === activeTab) return;
    setNavDirection("forward");
    setNavStack((prev) => [...prev, activeTab]);
    setActiveTab(target);
  };

  const backTarget: ActiveView = navStack[navStack.length - 1] ?? "browse";

  const goBack = () => {
    setProfileMenuOpen(false);
    setNavDirection("back");
    if (navStack.length === 0) {
      setActiveTab("browse");
      return;
    }
    const previous = navStack[navStack.length - 1];
    setNavStack((prev) => prev.slice(0, -1));
    setActiveTab(previous);
  };

  const togglePlan = (id: string) => {
    setPlans((prev) => prev.map((item) => item.id === id ? { ...item, enabled: !item.enabled } : item));
  };

  const capsuleBaseProgress = activeTab === "today" ? 0 : 1;
  const thumbProgress = dragProgress ?? capsuleBaseProgress;
  const isBrowseHighlighted = thumbProgress >= 0.5;

  const onCapsulePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !capsuleRef.current) return;
    const rect = capsuleRef.current.getBoundingClientRect();
    const travel = Math.max(1, (rect.width - 10) / 2);
    const startProgress = activeTab === "today" ? 0 : 1;
    capsuleDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startProgress,
      travel,
      moved: false,
      lastProgress: startProgress,
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ignore */ }
  };

  const onCapsulePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = capsuleDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    let next = drag.startProgress + dx / drag.travel;
    if (next < 0) next = next * 0.22;
    else if (next > 1) next = 1 + (next - 1) * 0.22;
    drag.lastProgress = next;
    setDragProgress(next);
  };

  const finishCapsuleDrag = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = capsuleDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    capsuleDrag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    if (!cancelled) {
      if (drag.moved) {
        openRootTab(drag.lastProgress >= 0.5 ? "browse" : "today");
      } else if (capsuleRef.current) {
        const rect = capsuleRef.current.getBoundingClientRect();
        openRootTab(event.clientX - rect.left >= rect.width / 2 ? "browse" : "today");
      }
    }
    setDragProgress(null);
  };

  const renderPairingPanel = () => (
    <section className="health-card">
      <div className="health-card-head">
        <h2 className="health-card-title">{currentBinding ? "更换智能药盒" : "添加智能药盒"}</h2>
        {currentBinding && (
          <button
            type="button"
            className="health-btn health-btn-secondary"
            onClick={() => { setShowRebindForm(false); resetPairing(); setPairingInput(""); }}
          >
            取消
          </button>
        )}
      </div>
      {!preview ? (
        <>
          {!busy && (
            <div className="health-scanner-box">
              <PairingScanner onRead={(value) => { setPairingInput(value); setError(""); }} />
            </div>
          )}
          <form className="health-form" onSubmit={(event) => void submitPreview(event)}>
            <label className="health-field-label" htmlFor="pair-input">配对码或短口令</label>
            <textarea
              id="pair-input"
              className="health-textarea"
              rows={2}
              value={pairingInput}
              disabled={busy}
              onChange={(event) => { setPairingInput(event.target.value); setError(""); }}
              placeholder="扫描或输入药盒屏幕上的配对内容 / 短口令"
              required
            />
            <div className="health-actions">
              <button className="health-btn health-btn-primary" disabled={busy || !pairingInput.trim()}>
                {busy ? "正在核对…" : "下一步：核对药盒"}
              </button>
            </div>
          </form>
        </>
      ) : (
        <div>
          <p className="health-card-desc">请核对下方特征码与药盒屏幕显示一致：</p>
          <dl className="health-kv-list">
            <dt>用药人</dt><dd>{patient?.displayName}</dd>
            <dt>设备 ID</dt><dd>{preview.deviceId}</dd>
            <dt>设备型号</dt><dd>{preview.deviceModel}</dd>
            <dt>特征码</dt><dd><span className="health-fingerprint-box">{preview.fingerprint}</span></dd>
          </dl>
          {preview.conflictType !== "NONE" && (
            <div className="health-warning-sheet">
              <strong>需要确认替换现有绑定</strong>
              <p style={{ margin: "4px 0 0" }}>{conflictText(preview.conflictType)} 确认后现有绑定将被替换。</p>
              <label>
                <input type="checkbox" checked={confirmRebind} disabled={busy} onChange={(event) => setConfirmRebind(event.target.checked)} />
                <span>我已核对并确认替换</span>
              </label>
            </div>
          )}
          <div className="health-actions">
            <button
              type="button"
              className="health-btn health-btn-primary"
              disabled={busy || (preview.conflictType !== "NONE" && !confirmRebind)}
              onClick={() => void submitConfirm()}
            >
              {busy ? "正在绑定…" : "确认绑定"}
            </button>
            <button
              type="button"
              className="health-btn health-btn-secondary"
              disabled={busy}
              onClick={() => { setPreview(null); setConfirmRebind(false); keyRef.current = ""; }}
            >
              返回修改
            </button>
          </div>
        </div>
      )}
    </section>
  );

  return (
    <div className="health-app">
      <header className="health-header">
        <div className="health-header-left">
          {context && (
            <button
              type="button"
              className="health-device-pill"
              title="查看药盒连接状态与设备管理"
              onClick={() => openSubView("device")}
            >
              <span className="health-device-pill-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="14" rx="3" />
                  <path d="M9 5v14M15 5v14M3 12h18" />
                </svg>
              </span>
              <span className="health-device-pill-label">
                <span>{pillStatus.label}</span>
                <span className={`health-dot ${pillStatus.dot}`} aria-hidden="true"></span>
              </span>
            </button>
          )}
        </div>
        {context && (
          <div className="health-top-actions">
            <div className="health-avatar-wrap">
              <button
                type="button"
                className="health-avatar-btn"
                aria-label="个人头像与账号"
                aria-expanded={profileMenuOpen}
                title={context.displayName}
                onClick={() => setProfileMenuOpen((open) => !open)}
              >
                {avatarUrl ? <img src={avatarUrl} alt="用户头像" /> : <DefaultAvatarIcon size={22} />}
              </button>
              {profileMenuOpen && (
                <>
                  <div className="health-popover-backdrop" aria-hidden="true" onClick={() => setProfileMenuOpen(false)} />
                  <div className="health-profile-popover" role="dialog" aria-label="个人资料">
                  <div className="health-profile-pop-head">
                    <span className="health-avatar-lg">
                      {avatarUrl ? <img src={avatarUrl} alt="用户头像" /> : <DefaultAvatarIcon size={30} />}
                    </span>
                    <div className="health-profile-pop-info">
                      <strong>{context.displayName}</strong>
                      <span>{patient ? `当前档案：${patient.displayName}` : "健康管理账号"}</span>
                    </div>
                  </div>
                  <div className="health-profile-pop-actions">
                    <label className="health-pop-action">
                      <span>更换头像</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === "string") {
                              setAvatarUrl(reader.result);
                              saveAvatar(context.actorId, reader.result);
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    {avatarUrl && (
                      <button
                        type="button"
                        className="health-pop-action"
                        onClick={() => {
                          setAvatarUrl("");
                          saveAvatar(context.actorId, "");
                        }}
                      >
                        恢复默认头像
                      </button>
                    )}
                    <button
                      type="button"
                      className="health-pop-action is-danger"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void submitLogout();
                      }}
                    >
                      退出登录
                    </button>
                  </div>
                </div>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="health-main" id="main">
        {error && (
          <div className="health-banner health-banner-error" role="alert">
            <span>{error}</span>
            <button type="button" className="health-banner-close" aria-label="关闭提示" onClick={() => setError("")}>×</button>
          </div>
        )}
        {notice && (
          <div className="health-toast" role="status" onClick={() => setNotice("")}>
            <span>{notice}</span>
          </div>
        )}

        {loading ? (
          <section className="health-card"><p role="status">正在同步健康数据…</p></section>
        ) : !token ? (
          <div className="health-login-wrap">
            <section className="health-card">
              <div className="health-login-hero">
                <span className="health-brand-icon" aria-hidden="true">♥</span>
                <h1>登录智能药盒</h1>
                <p>查看每日用药、下发计划与提醒</p>
              </div>
              <form className="health-form" onSubmit={(event) => void submitLogin(event)}>
                <label className="health-field-label" htmlFor="pair-username">账号</label>
                <input id="pair-username" className="health-input" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
                <label className="health-field-label" htmlFor="pair-password">密码</label>
                <input id="pair-password" className="health-input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                <button className="health-btn health-btn-primary health-btn-full" disabled={busy}>{busy ? "登录中…" : "登录"}</button>
              </form>
            </section>
          </div>
        ) : !context ? (
          <section className="health-card">
            <h2 className="health-card-title">暂时无法读取账号信息</h2>
            <div className="health-actions">
              <button type="button" className="health-btn health-btn-primary" onClick={() => void retryContext()}>重新获取</button>
              <button type="button" className="health-btn health-btn-secondary" onClick={() => void submitLogout()}>退出登录</button>
            </div>
          </section>
        ) : (
          <>
            {pending && pendingActor === context.actorId && (
              <section className="health-card">
                <div className="health-card-head">
                  <h2 className="health-card-title">有一笔待确认的药盒绑定</h2>
                  <span className="health-tag health-tag-pink">待处理</span>
                </div>
                <p className="health-card-desc">设备 {pending.deviceId} 上次提交结果尚不确定，请查询或安全取消。</p>
                <div className="health-actions">
                  <button type="button" className="health-btn health-btn-primary" disabled={busy} onClick={() => void recoverConfirmation(false)}>查询结果</button>
                  <button type="button" className="health-btn health-btn-secondary" disabled={busy} onClick={() => void recoverConfirmation(true)}>安全取消</button>
                </div>
              </section>
            )}

            {/* TAB 1: 今日用药 */}
            {activeTab === "today" && (
              <div key="today" className={`health-view is-${navDirection}`}>
                <div className="health-page-head">
                  <h1>今日用药</h1>
                  <span className="health-page-date">{todayString()}</span>
                </div>

                <section className="health-card">
                  <div className="health-progress-row">
                    <div className="health-ring-wrap">
                      <svg className="health-ring-svg" viewBox="0 0 78 78">
                        <circle cx="39" cy="39" r="31" fill="none" stroke="#ece5d8" strokeWidth="8" />
                        <circle
                          cx="39" cy="39" r="31" fill="none"
                          stroke={confirmedDoses === TOTAL_DAILY_DOSES ? "#4e9d68" : "#21483b"}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringCircumference * (1 - progressRatio)}
                        />
                      </svg>
                      <div className="health-ring-center">{confirmedDoses}/{TOTAL_DAILY_DOSES}</div>
                    </div>
                    <div className="health-progress-info">
                      <h2>{confirmedDoses === TOTAL_DAILY_DOSES ? "今日用药已全部完成" : `今日已完成 ${confirmedDoses} 次，待服 ${TOTAL_DAILY_DOSES - confirmedDoses} 次`}</h2>
                    </div>
                  </div>
                </section>

                <div className="health-section-head">
                  <h2>需要关注</h2>
                  {events.length === 0 && (
                    <button
                      type="button"
                      className="health-reset-link"
                      onClick={() => { setEvents(INITIAL_EVENTS); setConfirmedDoses(1); setOpenSwipeId(null); }}
                    >
                      恢复演示
                    </button>
                  )}
                </div>

                <section className="health-card health-swipe-card">
                  {events.length === 0 ? (
                    <div className="health-all-clear">
                      <span className="health-clear-icon" aria-hidden="true">✓</span>
                      <span>当前无异常或待处理事项</span>
                    </div>
                  ) : (
                    <div className="health-swipe-list">
                      {events.map((item) => (
                        <SwipeableEventRow
                          key={item.id}
                          item={item}
                          isOpen={openSwipeId === item.id}
                          onOpenChange={setOpenSwipeId}
                          onResolve={resolveEvent}
                          onSnooze={snoozeEvent}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 浏览目录（Apple Health 风格分类页） */}
            {activeTab === "browse" && (
              <div key="browse" className={`health-view is-${navDirection}`}>
                <div className="health-page-head">
                  <h1>浏览</h1>
                </div>

                <section className="health-card health-browse-card">
                  <div className="health-browse-list">
                    <button type="button" className="health-browse-row" onClick={() => openSubView("plans")}>
                      <span className="health-browse-icon is-plan" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                          <rect x="4" y="5" width="16" height="15" rx="3.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" />
                          <path d="M8.5 3.5v3M15.5 3.5v3M4 9.5h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                          <path d="M9.2 14.5l2 2 3.8-3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                      <span className="health-browse-text">
                        <strong>计划与提醒</strong>
                        <span>处方核对、下发计划、设定用药提醒</span>
                      </span>
                      <span className="health-chevron" aria-hidden="true">›</span>
                    </button>

                    <button type="button" className="health-browse-row" onClick={() => openSubView("charts")}>
                      <span className="health-browse-icon is-chart" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                          <path d="M4 17.5c2.2-3.5 4.2-6 6.2-6 2 0 3.2 2.4 4.8 2.4 1.6 0 3.1-2.5 5-6.4V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19v-1.5Z" fill="currentColor" fillOpacity="0.16" />
                          <path d="M4 17.5c2.2-3.5 4.2-6 6.2-6 2 0 3.2 2.4 4.8 2.4 1.6 0 3.1-2.5 5-6.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                          <circle cx="20" cy="7.5" r="2" fill="currentColor" />
                        </svg>
                      </span>
                      <span className="health-browse-text">
                        <strong>健康图表与余量</strong>
                        <span>按时服药率、依从性趋势、六仓余量</span>
                      </span>
                      <span className="health-chevron" aria-hidden="true">›</span>
                    </button>

                    <button type="button" className="health-browse-row" onClick={() => openSubView("device")}>
                      <span className="health-browse-icon is-device" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                          <rect x="3.5" y="5.5" width="17" height="13" rx="3.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" />
                          <path d="M9.2 5.5v13M14.8 5.5v13M3.5 12h17" stroke="currentColor" strokeWidth="1.5" />
                        </svg>
                      </span>
                      <span className="health-browse-text">
                        <strong>我的药盒</strong>
                        <span>{currentBinding ? `${currentBinding.deviceId} · 设备状态与更换` : "绑定智能药盒与账号设置"}</span>
                      </span>
                      <span className="health-chevron" aria-hidden="true">›</span>
                    </button>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: 下发计划 & 设定提醒 */}
            {activeTab === "plans" && (
              <div key="plans" className={`health-view is-${navDirection}`}>
                <button type="button" className="health-back-link" onClick={goBack}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                  <span>{VIEW_LABELS[backTarget]}</span>
                </button>
                <div className="health-page-head">
                  <h1>计划与提醒</h1>
                  <button
                    type="button"
                    className="health-head-action"
                    onClick={() => setShowNewPlan((open) => !open)}
                  >
                    {showNewPlan ? "收起" : "+ 新建"}
                  </button>
                </div>

                {showNewPlan && (
                  <MedicationPlanForm
                    onSubmit={(newPlan) => {
                      setPlans((prev) => [newPlan, ...prev]);
                      setShowNewPlan(false);
                      setNotice(currentBinding
                        ? `已核对并下发「${newPlan.planName}」至 ${currentBinding.deviceId}`
                        : `已保存「${newPlan.planName}」（绑定药盒后可下发）`);
                    }}
                    onCancel={() => setShowNewPlan(false)}
                  />
                )}

                <div className="health-section-head">
                  <h2>当前用药计划</h2>
                </div>
                {plans.map((plan) => (
                  <section key={plan.id} className={`health-card health-plan-card ${!plan.enabled ? "is-paused" : ""}`}>
                    <div className="health-card-head">
                      <div>
                        <h3 className="health-card-title">{plan.planName}</h3>
                        <p className="health-plan-sub">
                          {plan.medications.length} 种药品 · {plan.reminderMode}
                        </p>
                      </div>
                      <label className="health-switch" aria-label={`切换${plan.planName}`}>
                        <input type="checkbox" checked={plan.enabled} onChange={() => togglePlan(plan.id)} />
                        <span className="health-switch-slider"></span>
                      </label>
                    </div>
                    <div className="health-list">
                      {plan.medications.map((med) => (
                        <div key={med.id} className="health-list-item">
                          <div className="health-list-meta">
                            <strong>
                              {med.name}{med.strength ? ` · ${med.strength}` : ""}
                            </strong>
                            <span>
                              {med.slot} 号仓 · {med.route}每次 {med.dose.quantity} {med.dose.unit} · {med.times.join(" / ")}
                            </span>
                            <span>
                              {med.startDate} 至 {med.endDate}{med.instructions ? ` · ${med.instructions}` : ""}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

                <div className="health-section-head">
                  <h2>提醒方式</h2>
                </div>
                <section className="health-card health-swipe-card">
                  <div className="health-list">
                    <div className="health-list-item">
                      <div className="health-list-meta">
                        <strong>药仓定位灯</strong>
                        <span>到点自动亮起目标药仓暖白导光灯</span>
                      </div>
                      <label className="health-switch" aria-label="切换药仓定位灯">
                        <input type="checkbox" checked={lightReminder} onChange={() => setLightReminder((v) => !v)} />
                        <span className="health-switch-slider"></span>
                      </label>
                    </div>
                    <div className="health-list-item">
                      <div className="health-list-meta">
                        <strong>蜂鸣提示音</strong>
                        <span>到点播放柔和提示音，辅助灯光提醒</span>
                      </div>
                      <label className="health-switch" aria-label="切换蜂鸣提示音">
                        <input type="checkbox" checked={soundReminder} onChange={() => setSoundReminder((v) => !v)} />
                        <span className="health-switch-slider"></span>
                      </label>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 3: 图表与库存 */}
            {activeTab === "charts" && (
              <div key="charts" className={`health-view is-${navDirection}`}>
                <button type="button" className="health-back-link" onClick={goBack}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                  <span>{VIEW_LABELS[backTarget]}</span>
                </button>
                <div className="health-page-head">
                  <h1>健康图表</h1>
                  <div className="health-segmented" role="tablist" aria-label="统计周期">
                    <span
                      className="health-segmented-thumb"
                      aria-hidden="true"
                      style={{ transform: `translate3d(${chartRange === "30d" ? "100%" : "0%"}, 0, 0)` }}
                    />
                    <button type="button" role="tab" aria-selected={chartRange === "7d"} onClick={() => setChartRange("7d")}>近 7 天</button>
                    <button type="button" role="tab" aria-selected={chartRange === "30d"} onClick={() => setChartRange("30d")}>近 30 天</button>
                  </div>
                </div>

                <div className="health-kpi-strip">
                  <div className="health-kpi-cell">
                    <span className="health-kpi-label">按时服药率</span>
                    <strong className="health-kpi-value" style={{ color: "var(--health-blue)" }}>{chartRange === "7d" ? "93%" : "89%"}</strong>
                    <span className="health-kpi-sub">较上周 +4%</span>
                  </div>
                  <div className="health-kpi-cell">
                    <span className="health-kpi-label">连续达标</span>
                    <strong className="health-kpi-value" style={{ color: "var(--health-green)" }}>{chartRange === "7d" ? "4天" : "11天"}</strong>
                    <span className="health-kpi-sub">无漏服</span>
                  </div>
                  <div className="health-kpi-cell">
                    <span className="health-kpi-label">待核实</span>
                    <strong className="health-kpi-value">{chartRange === "7d" ? "1次" : "3次"}</strong>
                    <span className="health-kpi-sub">开盖未确认</span>
                  </div>
                </div>

                {(() => {
                  const series = chartRange === "7d" ? WEEK_ADHERENCE : MONTH_ADHERENCE;
                  const avgRate = Math.round(series.reduce((sum, item) => sum + item.rate, 0) / series.length);
                  return (
                    <>
                      <div className="health-section-head">
                        <h2>趋势</h2>
                        <span className="health-chart-avg-legend">
                          <span className="health-chart-avg-dash" aria-hidden="true"></span>
                          <span>均值 {avgRate}%</span>
                        </span>
                      </div>
                      <section className="health-card" style={{ marginTop: 0 }}>
                        <div className="health-chart-stage" aria-label="每日服药完成率柱状图">
                          <div className="health-chart-plot">
                            <div
                              className="health-chart-avg-line"
                              style={{ bottom: `${avgRate}%` }}
                              aria-label={`平均值 ${avgRate}%`}
                            />
                            <div className="health-chart-bars">
                              {series.map((item, idx) => (
                                <div key={idx} className="health-bar-col">
                                  <span className="health-bar-val">{item.rate}%</span>
                                  <div className="health-bar-track" title={`${item.day} ${item.rate}%`}>
                                    <div
                                      className={`health-bar-fill ${item.rate === 100 ? "is-full" : ""}`}
                                      style={{ height: `${item.rate}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="health-chart-labels">
                            {series.map((item, idx) => (
                              <span key={idx} className="health-bar-label">{item.day}</span>
                            ))}
                          </div>
                        </div>
                      </section>
                    </>
                  );
                })()}

                <div className="health-section-head">
                  <h2>六仓余量估算</h2>
                </div>
                <div className="health-slot-grid">
                  {SLOT_INVENTORY.map((slot) => {
                    const pct = Math.round((slot.remain / slot.max) * 100);
                    const isLow = slot.remain > 0 && slot.remain <= 7;
                    return (
                      <div key={slot.slot} className="health-slot-tile">
                        <div className="health-slot-tile-head">
                          <span>{slot.slot} 号仓</span>
                          <span>{slot.remain > 0 ? `余 ${slot.remain} 粒` : "空仓"}</span>
                        </div>
                        <strong>{slot.name}</strong>
                        <div className="health-slot-meter">
                          <span className={isLow ? "is-low" : ""} style={{ width: `${pct}%` }}></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: 药盒与设置（只有未绑定或主动点“更换药盒”时才展示绑定表单） */}
            {activeTab === "device" && (
              <div key="device" className={`health-view is-${navDirection}`}>
                <button type="button" className="health-back-link" onClick={goBack}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                  <span>{VIEW_LABELS[backTarget]}</span>
                </button>
                <div className="health-page-head">
                  <h1>我的药盒</h1>
                </div>

                {displayedBindingState === "loading" ? (
                  <section className="health-card"><p role="status">正在查询药盒状态…</p></section>
                ) : displayedBindingState === "error" ? (
                  <section className="health-card">
                    <h2 className="health-card-title">无法获取药盒状态</h2>
                    <div className="health-actions">
                      <button type="button" className="health-btn health-btn-secondary" onClick={() => setBindingRevision((r) => r + 1)}>重新查询</button>
                    </div>
                  </section>
                ) : currentBinding ? (
                  <section className="health-card">
                    <div className="health-card-head">
                      <div>
                        <h2 className="health-card-title">智能六仓药盒 · {currentBinding.deviceId}</h2>
                        <p className="health-card-desc">
                          默认用药人：{patient?.displayName}（已随绑定固化）
                        </p>
                      </div>
                      <span className={`health-tag ${currentBinding.connectionStatus === "ONLINE" ? "health-tag-green" : ""}`}>
                        {currentBinding.connectionStatus === "ONLINE" ? "在线" : currentBinding.connectionStatus === "OFFLINE" ? "离线" : "状态未知"}
                      </span>
                    </div>
                    <div className="health-actions">
                      <button type="button" className="health-btn health-btn-secondary" onClick={() => setBindingRevision((r) => r + 1)}>刷新状态</button>
                      {canBind && !showRebindForm && (
                        <button type="button" className="health-btn health-btn-primary" onClick={() => { resetPairing(); setShowRebindForm(true); }}>
                          更换药盒
                        </button>
                      )}
                    </div>
                    <details className="health-details">
                      <summary>设备技术参数</summary>
                      <dl className="health-kv-list">
                        <dt>设备 ID</dt><dd>{currentBinding.deviceId}</dd>
                        <dt>绑定纪元</dt><dd>{currentBinding.bindingEpoch}</dd>
                      </dl>
                    </details>
                  </section>
                ) : null}

                {/* 已绑定时不显示绑定表单；未绑定或主动点击“更换药盒”时才显示 */}
                {!pending && canBind && (!currentBinding || showRebindForm) && renderPairingPanel()}

                {result && !showRebindForm && (
                  <section className="health-card">
                    <h2 className="health-card-title">最新绑定已确认</h2>
                    <p className="health-card-desc">设备 {result.deviceId}（纪元 {result.bindingEpoch}）已关联至 {patient?.displayName}。</p>
                  </section>
                )}

                <section className="health-card">
                  <div className="health-card-head">
                    <div>
                      <h2 className="health-card-title">账号与档案</h2>
                      <p className="health-card-desc">{context.displayName} · {context.roles.map((r) => r.displayName).join("、") || "标准用户"}</p>
                    </div>
                    <button type="button" className="health-btn health-btn-danger" onClick={() => void submitLogout()}>退出登录</button>
                  </div>

                  {/* 仅当账号下有多位监护对象时，在此处提供低调切换，不再占主屏 */}
                  {context.patients.length > 1 && (
                    <details className="health-details">
                      <summary>切换其他监护对象（当前：{patient?.displayName ?? "未选择"}）</summary>
                      <div className="health-mini-pills">
                        {context.patients.map((item) => (
                          <button
                            key={item.patientId}
                            type="button"
                            className="health-mini-pill"
                            aria-pressed={item.patientId === patientId}
                            onClick={() => {
                              setPatientId(item.patientId);
                              saveLockedPatient(context.actorId, item.patientId);
                              setShowRebindForm(false);
                              resetPairing();
                            }}
                          >
                            {item.displayName}（{item.relationship === "SELF" ? "本人" : "家人"}）
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>

      {/* Apple Health 风格底部弹性滑块胶囊（支持点击或鼠标/触控拖拽切换） */}
      {context && (
        <nav className="health-tabbar" aria-label="主功能菜单">
          <div
            ref={capsuleRef}
            className={`health-capsule ${dragProgress !== null ? "is-dragging" : ""}`}
            onPointerDown={onCapsulePointerDown}
            onPointerMove={onCapsulePointerMove}
            onPointerUp={(event) => finishCapsuleDrag(event, false)}
            onPointerCancel={(event) => finishCapsuleDrag(event, true)}
          >
            <span
              className="health-capsule-thumb"
              aria-hidden="true"
              style={{
                transform: `translate3d(${thumbProgress * 100}%, 0, 0)${dragProgress !== null ? " scaleX(1.04) scaleY(0.96)" : ""}`,
              }}
            />
            <button
              type="button"
              className="health-capsule-btn"
              aria-current={!isBrowseHighlighted ? "page" : undefined}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") openRootTab("today");
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              <span>今日</span>
            </button>
            <button
              type="button"
              className="health-capsule-btn"
              aria-current={isBrowseHighlighted ? "page" : undefined}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") openRootTab("browse");
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span>浏览</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
