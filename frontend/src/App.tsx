import { useReducer, useState } from "react";
import { MedboxScene } from "./components/MedboxScene";
import { demoReducer, describeSlot, initialState } from "./device/model";

export function App() {
  const [state, dispatch] = useReducer(demoReducer, initialState);
  const [view, setView] = useState<"model" | "concept">("model");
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
    </div>
  );
}
