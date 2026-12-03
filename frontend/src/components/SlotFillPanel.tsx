import { useEffect } from "react";
import {
  MAX_SLOT_PILLS,
  formatWeight,
  medicineCatalog,
  medicineKinds,
  slotIds,
  slotWeightGrams,
  type DemoAction,
  type DemoState,
  type MedicineKind,
} from "../device/model";

export function SlotFillPanel({
  state,
  onAction,
  onClose,
}: {
  state: DemoState;
  onAction: (action: DemoAction) => void;
  onClose: () => void;
}) {
  const slotId = state.selected;
  const slot = state.slots[slotId];
  const count = slot.pills.length;
  const weight = formatWeight(slotWeightGrams(slot));
  const currentMed = slot.medicine ? medicineCatalog[slot.medicine] : null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const chooseMedicine = (kind: MedicineKind) => {
    onAction({
      type: "configureSlot",
      slot: slotId,
      medicine: kind,
      count: count > 0 ? count : 1,
    });
  };

  const adjustCount = (delta: 1 | -1) => {
    if (!slot.medicine) return;
    const next = Math.max(0, Math.min(MAX_SLOT_PILLS, count + delta));
    onAction({
      type: "configureSlot",
      slot: slotId,
      medicine: slot.medicine,
      count: next,
    });
  };

  return (
    <aside
      className="fill-panel"
      role="dialog"
      aria-label={`${slotId}号药仓装填药物设置`}
    >
      <div className="fill-header">
        <h2>{slotId}号药仓 · 装填设置</h2>
        <button
          type="button"
          className="fill-close"
          onClick={onClose}
          aria-label="关闭装填设置"
        >
          关闭
        </button>
      </div>

      <div className="fill-slots" role="group" aria-label="切换配置药仓">
        {slotIds.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === slotId}
            onClick={() => onAction({ type: "select", slot: id })}
          >
            {id}号
          </button>
        ))}
      </div>

      <div className="fill-summary" aria-live="polite">
        <span>
          {currentMed ? `${currentMed.name} · ${count}粒` : "未指定药品"}
        </span>
        <strong>称重 {weight}</strong>
      </div>

      <div className="fill-choices" role="radiogroup" aria-label="选择本仓药品">
        {medicineKinds.map((kind) => {
          const info = medicineCatalog[kind];
          const selected = slot.medicine === kind;
          return (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={selected}
              className="fill-choice"
              onClick={() => chooseMedicine(kind)}
            >
              <div className="fill-med">
                <span className={`fill-swatch swatch-${kind}`} aria-hidden />
                <div>
                  <div className="fill-med-name">{info.name}</div>
                  <div className="fill-med-weight">
                    {formatWeight(info.weightGrams)} / 粒
                  </div>
                </div>
              </div>
              <span className="fill-badge">{selected ? "已选" : "选择"}</span>
            </button>
          );
        })}
      </div>

      <div className="fill-row fill-qty">
        <span className="fill-med-name">
          装填数量（最多 {MAX_SLOT_PILLS} 粒）
        </span>
        <div className="fill-stepper">
          <button
            type="button"
            disabled={!slot.medicine || count === 0}
            aria-label="减少一粒"
            onClick={() => adjustCount(-1)}
          >
            −
          </button>
          <span className="fill-count" aria-live="polite">
            {count}
          </span>
          <button
            type="button"
            disabled={!slot.medicine || count >= MAX_SLOT_PILLS}
            aria-label="增加一粒"
            onClick={() => adjustCount(1)}
          >
            +
          </button>
        </div>
      </div>

      <div className="fill-footer">
        <button
          type="button"
          className="fill-secondary"
          onClick={() => onAction({ type: "toggle", slot: slotId })}
        >
          {slot.open ? "合上仓盖" : "开盖查看"}
        </button>
        <button
          type="button"
          className="fill-danger"
          disabled={!slot.medicine && count === 0}
          onClick={() =>
            onAction({
              type: "configureSlot",
              slot: slotId,
              medicine: null,
              count: 0,
            })
          }
        >
          清空本仓
        </button>
      </div>

      <p className="fill-note">
        每仓仅限一种药品，配置实时同步仓内药粒与显示器名称及称重。
      </p>
    </aside>
  );
}
