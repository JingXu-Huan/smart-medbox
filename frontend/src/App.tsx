import { useReducer, useState } from "react";
import { MedboxScene, type ViewRequest } from "./components/MedboxScene";
import { useSoundFeedback } from "./components/useSoundFeedback";
import {
  demoReducer,
  describeSlot,
  initialState,
  type DemoAction,
} from "./device/model";

export function App() {
  const [state, dispatch] = useReducer(demoReducer, initialState);
  const [view, setView] = useState<"model" | "concept">("model");
  const [viewRequest, setViewRequest] = useState<ViewRequest>({
    view: "front",
    revision: 0,
  });
  const inspect = (view: ViewRequest["view"]) =>
    setViewRequest((previous) => ({ view, revision: previous.revision + 1 }));
  const sound = useSoundFeedback();
  const act = (action: DemoAction) => {
    dispatch(action);
    if (action.type === "toggle") {
      sound.play(state.slots[action.slot].open ? "close" : "open");
    } else if (
      action.type === "select" ||
      action.key === "up" ||
      action.key === "down"
    ) {
      sound.play("select");
    } else if (action.key === "back") {
      sound.play("back");
    } else if (state.slots[state.selected].open) {
      sound.play("confirm");
    }
  };
  return (
    <div className="app">
      <main id="main">
        <section className="visual" data-view={view} aria-label="药盒预览">
          <div className="preview-toolbar">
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
            <div
              className="model-tools"
              role="group"
              aria-label="模型观察与声音"
            >
              {view === "model" && (
                <>
                  <button onClick={() => inspect("bottom")}>查看底部</button>
                  <button onClick={() => inspect("front")}>回到正面</button>
                </>
              )}
              <button
                className="sound-toggle"
                aria-label="声音反馈"
                aria-pressed={sound.enabled}
                aria-describedby="sound-hint"
                onClick={sound.toggle}
              >
                声音：{sound.enabled ? "开" : "关"}
              </button>
            </div>
          </div>
          <p id="sound-hint" className="sr-only" role="status">
            {!sound.enabled
              ? "已静音"
              : sound.unavailable
                ? "当前浏览器无法播放提示音，文字操作仍可用。"
                : "操作时播放轻柔提示音"}
          </p>
          {view === "model" ? (
            <MedboxScene
              state={state}
              onAction={act}
              viewRequest={viewRequest}
            />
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
              ? "点击仓盖与盒上按键 · 拖动可翻到底部 · 滚轮缩放"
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
