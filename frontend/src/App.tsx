import { useEffect, useState } from "react";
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
  const change = (slot: number) => {
    setState(selectSlot(slot));
    sound.play("select");
  };
  const toggleLid = () => {
    setState((s) => ({ ...s, open: !s.open, confirmed: false }));
    sound.play(state.open ? "close" : "open");
  };
  const confirm = () => {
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
        <span className="connection">{apiStatus}</span>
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
            当前操作仅用于交互演示。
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
            <p>选择仓位，查看对应药仓的开盖与定位灯效果。</p>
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
                disabled={!state.open || state.confirmed}
              >
                确认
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
              本地演示操作不会生成取药记录。联网计划、离线队列及业务确认将在后续接入。
            </p>
          </aside>
        </div>
      </main>
      <footer>
        <span>React · Three.js · Spring Boot · PostgreSQL</span>
        <span>毕业设计工程骨架 v0.1</span>
      </footer>
    </div>
  );
}
