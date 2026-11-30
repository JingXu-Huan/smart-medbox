import { useEffect, useReducer, useState } from "react";
import { MedboxScene } from "./components/MedboxScene";
import { demoReducer, describeSlot, initialState } from "./device/model";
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
  const [state, dispatch] = useReducer(demoReducer, initialState);
  const [view, setView] = useState<"model" | "concept">("model");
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
          <h1>六仓药盒，直接交互</h1>
          <p>
            点击药仓与盒上按键，体验开盖、定位与确认。
            <br />
            当前操作仅用于本地演示。
          </p>
        </section>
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
            <MedboxScene state={state} onAction={dispatch} />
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
              ? "点击仓盖开合 · 点击盒上按键操作 · 拖动旋转 · 滚轮缩放"
              : "按提供的原始效果图展示"}
          </p>
          <p className="sr-only" id="scene-keyboard">
            键盘：1至6选择药仓，空格开合当前仓，上下方向键切换仓位，Enter确认，Escape返回。
          </p>
          <p className="sr-only" role="status">
            {describeSlot(state)}。{state.notice}
          </p>
        </section>
      </main>
      <footer>
        <span>本地演示不生成取药记录</span>
        <span>毕业设计工程骨架 v0.1</span>
      </footer>
    </div>
  );
}
