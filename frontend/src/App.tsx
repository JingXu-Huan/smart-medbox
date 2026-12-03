import { useEffect, useReducer, useRef, useState } from "react";
import { DemoIntakePanel } from "./components/DemoIntakePanel";
import { activeTask, canConfirm, type DemoPlan } from "./device/intake";
import { DemoDevice } from "./services/demoIntake";
import { MedboxScene } from "./components/MedboxScene";
import { SlotFillPanel } from "./components/SlotFillPanel";
import { useSoundFeedback } from "./components/useSoundFeedback";
import {
  demoReducer,
  describeSlot,
  initialState,
  formatWeight,
  medicineCatalog,
  type DemoAction,
  type SlotId,
} from "./device/model";

export function App() {
  const [state, dispatch] = useReducer(demoReducer, initialState);
  const [view, setView] = useState<"model" | "concept">("model");
  const sound = useSoundFeedback();
  const [fillOpen, setFillOpen] = useState(false);
  const holding = state.holding ? medicineCatalog[state.holding] : null;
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
    const slot = task.slot as SlotId;
    if (state.slots[slot].open) dispatch({ type: "toggle", slot });
    dispatch({ type: "select", slot });
    sound.play("select");
  }, [task, sound, state.slots]);

  const connectDemo = (token: string) => {
    setLinked(true);
    setOnline(false);
    setPlan(null);
    setSentTask(null);
    setConfirmation("");
    setFillOpen(false);
    dispatch({ type: "drop" });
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
      sentTask === task.taskId ||
      sending ||
      !canConfirm(
        plan,
        Date.now(),
        online,
        state.selected,
        state.slots[state.selected].open,
      )
    )
      return;
    setSending(true);
    try {
      await device.confirm(state.selected, state.slots[state.selected].open);
      setSentTask(task.taskId);
      setConfirmation("Broker 已接收；是否入账请刷新后台记录。");
      sound.play("confirm");
    } catch (error) {
      setConfirmation(error instanceof Error ? error.message : "发送失败");
    } finally {
      setSending(false);
    }
  };
  const act = (action: DemoAction) => {
    if (linked) {
      if (action.type === "key" && action.key === "confirm") {
        void confirmLinked();
        return;
      }
      if (
        ["pick", "drop", "place", "take", "configureSlot"].includes(action.type)
      )
        return;
    }
    dispatch(action);
  };
  const disconnectDemo = () => {
    device.close();
    setLinked(false);
    setOnline(false);
    setPlan(null);
    setDeviceStatus("");
    setConfirmation("");
  };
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
              }}
            >
              外观参考
            </button>
            <button
              className="demo-nav"
              onClick={() =>
                document.getElementById("demo-intake")?.scrollIntoView()
              }
            >
              联网演示
            </button>
          </div>
          <button
            className="sound-toggle"
            aria-label="声音反馈"
            aria-pressed={sound.enabled}
            aria-describedby="sound-hint"
            onClick={sound.toggle}
          >
            声音：{sound.enabled ? "开" : "关"}
          </button>
          <p id="sound-hint" className="sr-only" role="status">
            {!sound.enabled
              ? "已静音"
              : sound.unavailable
                ? "当前浏览器无法播放提示音，文字操作仍可用。"
                : "操作时播放轻柔提示音"}
          </p>
          {view === "model" ? (
            <>
              <MedboxScene
                state={state}
                onAction={act}
                onScreenClick={
                  linked ? undefined : () => setFillOpen((open) => !open)
                }
                soundOn={sound.enabled}
                externalConfirm={linked}
              />
              {!linked && fillOpen && (
                <SlotFillPanel
                  state={state}
                  onAction={dispatch}
                  onClose={() => setFillOpen(false)}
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
              ? holding
                ? `已拾取 ${holding.name}（${formatWeight(holding.weightGrams)}）· 点击已打开的药仓放入`
                : "点击仓盖开合 · 点击屏幕配药 · 从右侧托盘拾取 · 拖动旋转"
              : "按提供的原始效果图展示"}
          </p>
          <p className="sr-only" id="scene-keyboard">
            键盘：1至6选择药仓，空格开合当前仓，上下方向键切换仓位，Q/W/E拾取，P放入，Backspace取出一粒，Enter确认，Escape返回。
          </p>
          <p className="sr-only" role="status">
            {describeSlot(state)}。{state.notice}
          </p>
        </section>
        <div id="demo-intake" className="demo-panel" aria-label="模拟设备控制">
          <p role="status">
            {linked ? deviceStatus : "本地演示 · 不会生成取药记录"}
          </p>
          {linked && (
            <button onClick={disconnectDemo} disabled={sending}>
              返回本地演示
            </button>
          )}
          {task && (
            <>
              <p role="status">
                模拟任务到点：请打开 {task.slot} 号仓后确认取药。
              </p>
              <button
                onClick={() =>
                  act({ type: "toggle", slot: task.slot as SlotId })
                }
                disabled={sentTask === task.taskId}
              >
                {state.slots[task.slot as SlotId].open
                  ? "合上药仓"
                  : "打开药仓"}
              </button>
              <button
                onClick={() => void confirmLinked()}
                disabled={
                  sending ||
                  sentTask === task.taskId ||
                  !canConfirm(
                    plan,
                    now,
                    online,
                    state.selected,
                    state.slots[state.selected].open,
                  )
                }
              >
                确认取药
              </button>
            </>
          )}
          {confirmation && <p role="status">{confirmation}</p>}
          <DemoIntakePanel connect={connectDemo} online={online} />
        </div>
      </main>
    </div>
  );
}
