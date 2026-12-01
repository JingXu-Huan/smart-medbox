import { useReducer, useState } from "react";
import { MedboxScene } from "./components/MedboxScene";
import { SlotFillPanel } from "./components/SlotFillPanel";
import {
  demoReducer,
  describeSlot,
  formatWeight,
  initialState,
  medicineCatalog,
} from "./device/model";

export function App() {
  const [state, dispatch] = useReducer(demoReducer, initialState);
  const [view, setView] = useState<"model" | "concept">("model");
  const [soundOn, setSoundOn] = useState(true);
  const [fillOpen, setFillOpen] = useState(false);
  const holdingInfo =
    state.holding !== null ? medicineCatalog[state.holding] : null;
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
          </div>
          {view === "model" && (
            <button
              className="sound-toggle"
              aria-pressed={soundOn}
              onClick={() => setSoundOn((on) => !on)}
            >
              {soundOn ? "提示音 · 开" : "提示音 · 关"}
            </button>
          )}
          {view === "model" ? (
            <>
              <MedboxScene
                state={state}
                onAction={dispatch}
                onScreenClick={() => setFillOpen((open) => !open)}
                soundOn={soundOn}
              />
              {fillOpen && (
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
              ? holdingInfo
                ? `已拾取 ${holdingInfo.name}（${formatWeight(holdingInfo.weightGrams)}）· 点击已打开的药仓放入 · 再点托盘或按 Esc 取消`
                : "点击仓盖开合 · 点击屏幕配药 · 点击右侧托盘拾取放入 · 拖动旋转"
              : "按提供的原始效果图展示"}
          </p>
          <p className="sr-only" id="scene-keyboard">
            键盘：1至6选择药仓，空格开合当前仓，上下方向键切换仓位，Q/W/E拾取托盘药物，P放入当前打开仓，Backspace取出一粒，Enter确认，Escape取消拾取或返回。
          </p>
          <p className="sr-only" role="status">
            {describeSlot(state)}。{state.notice}
          </p>
        </section>
      </main>
    </div>
  );
}
