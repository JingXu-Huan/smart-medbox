import { useEffect, useRef, useState } from "react";
import { DemoIntakePanel } from "./components/DemoIntakePanel";
import { activeTask, canConfirm } from "./device/intake";
import type { DemoPlan } from "./device/intake";
import { DemoDevice } from "./services/demoIntake";
import { MedboxScene } from "./components/MedboxScene";
import { useSoundFeedback } from "./components/useSoundFeedback";
import { initialState, selectSlot } from "./device/model";
import { getProjectInfo } from "./services/project";

export function App() {
  const [apiStatus, setApiStatus] = useState("正在检测 API 骨架");
  useEffect(() => {
    const controller = new AbortController();
    getProjectInfo(controller.signal)
      .then(() => setApiStatus("API 骨架已连接 · MQTT 未接入"))
      .catch(() => {
        if (!controller.signal.aborted)
          setApiStatus("API 未连接 · 本地演示可用");
      });
    return () => controller.abort();
  }, []);
  const [state, setState] = useState(initialState);
  const [view, setView] = useState<"model" | "concept">("model");
  const sound = useSoundFeedback();
  const [device] = useState(() => new DemoDevice());
  const [linked, setLinked] = useState(false);
  const [online, setOnline] = useState(false);
  const [plan, setPlan] = useState<DemoPlan | null>(null);
  const [now, setNow] = useState(Date.now);
  const [deviceStatus, setDeviceStatus] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [sentTask, setSentTask] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const lastReminder = useRef<string | null>(null);
  const task = online ? activeTask(plan, now) : null;
  useEffect(() => () => device.close(), [device]);
  useEffect(() => {
    if (!online) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [online]);
  useEffect(() => {
    if (!task || lastReminder.current === task.taskId) return;
    lastReminder.current = task.taskId;
    setState(selectSlot(task.slot));
    sound.play("select");
  }, [task, sound]);

  const connectDemo = (token: string) => {
    setLinked(true);
    setOnline(false);
    setPlan(null);
    setConfirmation("");
    setState(initialState);
    setDeviceStatus("正在连接设备");
    device.connect(
      token,
      (ready, detail) => {
        setOnline(ready);
        setDeviceStatus(detail);
        if (ready) sound.play("select");
      },
      (received) => {
        setPlan(received);
        setDeviceStatus("已接收模拟计划，等待到点");
      },
    );
    // Unlock Web Audio synchronously on the operator's click where allowed.
    sound.play("select");
  };
  const confirmLinked = async () => {
    if (
      !task ||
      sending ||
      !canConfirm(plan, Date.now(), online, state.selected, state.open)
    )
      return;
    setSending(true);
    try {
      await device.confirm(state.selected, state.open);
      setSentTask(task.taskId);
      setConfirmation("Broker 已接收；是否入账请刷新后台记录。");
      sound.play("confirm");
    } catch (error) {
      setConfirmation(error instanceof Error ? error.message : "发送失败");
    } finally {
      setSending(false);
    }
  };
  const change = (slot: number) => {
    setState(selectSlot(slot));
    sound.play("select");
  };
  const toggleLid = () => {
    setState((s) => ({ ...s, open: !s.open, confirmed: false }));
    sound.play(state.open ? "close" : "open");
  };
  const confirm = () => {
    if (linked) {
      void confirmLinked();
      return;
    }
    if (!state.open || state.confirmed) return;
    setState((s) => ({ ...s, confirmed: true }));
    sound.play("confirm");
  };
  const back = () => {
    setState(selectSlot(state.selected));
    sound.play("back");
  };
  return (
    <div className="app">
      <header>
        <a className="brand" href="#main">
          智能药盒<span>六仓虚拟仿真</span>
        </a>
        <span className="connection">{linked ? deviceStatus : apiStatus}</span>
      </header>
      <main id="main">
        <section className="intro">
          <h1>
            让每一次提醒
            <br />
            都有明确的方向
          </h1>
          <p>
            从一个药仓开始，体验开盖、定位与确认。
            <br />
            当前操作仅用于模拟演示。
          </p>
        </section>
        <div className="workbench">
          <section className="visual" aria-label="药盒预览">
            <div className="view-switch" role="group" aria-label="预览方式">
              <button
                aria-pressed={view === "model"}
                onClick={() => setView("model")}
              >
                3D 交互
              </button>
              <button
                aria-pressed={view === "concept"}
                onClick={() => setView("concept")}
              >
                外观参考
              </button>
            </div>
            {view === "model" ? (
              <MedboxScene state={state} />
            ) : (
              <figure>
                <img
                  src="/medbox-concept.png"
                  alt="六仓药盒概念效果图：两行三列，2号仓打开，配浅杏彩屏和四个按键"
                />
                <figcaption>产品概念效果图 · 外观设计参考</figcaption>
              </figure>
            )}
            <p className="visual-hint">
              {view === "model"
                ? "拖动旋转 · 滚轮缩放"
                : "按提供的原始效果图展示"}
            </p>
          </section>
          <aside className="controls" aria-label="文字操作区">
            <h2>{state.selected} 号药仓</h2>
            <p className="slot-state" role="status">
              {state.confirmed
                ? "已确认演示操作"
                : state.open
                  ? "药仓已打开"
                  : "药仓已合盖"}
            </p>
            <p role="status">
              {task
                ? `模拟任务到点：请打开 ${task.slot} 号仓后确认取药。`
                : online && plan && now > Date.parse(plan.task.windowEnd)
                  ? "模拟任务确认时段已结束。"
                  : "选择仓位，查看对应药仓的开盖与定位灯效果。"}
            </p>
            {linked && confirmation && <p role="status">{confirmation}</p>}
            <div className="slots" role="group" aria-label="选择药仓">
              {[1, 2, 3, 4, 5, 6].map((slot) => (
                <button
                  key={slot}
                  aria-label={`${slot}号药仓`}
                  aria-pressed={state.selected === slot}
                  onClick={() => change(slot)}
                >
                  {slot}
                </button>
              ))}
            </div>
            <button className="primary" onClick={toggleLid}>
              {state.open ? "合上药仓" : "打开药仓"}
            </button>
            <div
              className="hardware-keys"
              role="group"
              aria-label="四键交互演示"
            >
              <button
                onClick={() =>
                  change(state.selected === 1 ? 6 : state.selected - 1)
                }
              >
                上翻
              </button>
              <button
                onClick={confirm}
                disabled={
                  linked
                    ? sending ||
                      !task ||
                      sentTask === task.taskId ||
                      !canConfirm(plan, now, online, state.selected, state.open)
                    : !state.open || state.confirmed
                }
              >
                {linked ? "确认取药" : "确认"}
              </button>
              <button
                onClick={() =>
                  change(state.selected === 6 ? 1 : state.selected + 1)
                }
              >
                下翻
              </button>
              <button onClick={back}>返回</button>
            </div>
            <button
              className="sound-toggle"
              aria-label="声音反馈"
              aria-pressed={sound.enabled}
              aria-describedby="sound-hint"
              onClick={sound.toggle}
            >
              声音反馈：{sound.enabled ? "开" : "关"}
            </button>
            <p id="sound-hint" className="sound-hint" role="status">
              {!sound.enabled
                ? "已静音，仍可查看文字与定位灯提示。"
                : sound.unavailable
                  ? "当前浏览器无法播放提示音，文字操作仍可用。"
                  : "选仓、开合盖与确认时播放轻柔提示音。"}
            </p>
            <p className="local-note">
              断开设备连接时不会生成取药记录。当前不支持离线补传。
            </p>
          </aside>
        </div>
        <DemoIntakePanel connect={connectDemo} online={online} />
      </main>
      <footer>
        <span>React · Three.js · Spring Boot · PostgreSQL</span>
        <span>毕业设计工程骨架 v0.1</span>
      </footer>
    </div>
  );
}
