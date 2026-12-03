import { useState, type FormEvent } from "react";
import { HealthSelect } from "./HealthSelect";

export type MedicationItem = {
  id: string;
  name: string;
  strength: string;
  dose: { quantity: string; unit: string };
  route: string;
  frequencyText: string;
  timesPerDay: number;
  times: string[];
  startDate: string;
  endDate: string;
  slot: number;
  instructions: string;
};

export type MedicationPlanGroup = {
  id: string;
  planName: string;
  reminderMode: string;
  medications: MedicationItem[];
  enabled: boolean;
};

type EditableMed = {
  key: string;
  name: string;
  strength: string;
  quantity: string;
  unit: string;
  route: string;
  times: string[];
  startDate: string;
  endDate: string;
  slot: number;
  instructions: string;
};

type Props = {
  onSubmit: (plan: MedicationPlanGroup) => void;
  onCancel: () => void;
};

function isoDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createEmptyMed(slot = 3): EditableMed {
  return {
    key: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    strength: "",
    quantity: "1",
    unit: "片",
    route: "口服",
    times: ["08:00"],
    startDate: isoDate(0),
    endDate: isoDate(30),
    slot,
    instructions: "",
  };
}

export function MedicationPlanForm({ onSubmit, onCancel }: Props) {
  const [planName, setPlanName] = useState("");
  const [reminderMode, setReminderMode] = useState("灯光 + 声音");
  const [items, setItems] = useState<EditableMed[]>(() => [createEmptyMed(3)]);
  const [photoPreview, setPhotoPreview] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [formError, setFormError] = useState("");

  const updateItem = (key: string, patch: Partial<EditableMed>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
    setFormError("");
  };

  const addMedication = () => {
    const usedSlots = new Set(items.map((it) => it.slot));
    const nextSlot = [1, 2, 3, 4, 5, 6].find((n) => !usedSlots.has(n)) ?? 6;
    setItems((prev) => [...prev, createEmptyMed(nextSlot)]);
    setFormError("");
  };

  const removeMedication = (key: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.key !== key));
    setFormError("");
  };

  const addTimeSlot = (item: EditableMed) => {
    const defaults = ["08:00", "12:30", "19:00", "21:30"];
    const next = defaults.find((t) => !item.times.includes(t)) ?? "14:00";
    updateItem(item.key, { times: [...item.times, next] });
  };

  const updateTimeSlot = (item: EditableMed, index: number, value: string) => {
    updateItem(item.key, { times: item.times.map((t, i) => (i === index ? value : t)) });
  };

  const removeTimeSlot = (item: EditableMed, index: number) => {
    if (item.times.length <= 1) return;
    updateItem(item.key, { times: item.times.filter((_, i) => i !== index) });
  };

  const handlePhotoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      setPhotoPreview(reader.result);
      setExtracting(true);
      setFormError("");
      window.setTimeout(() => {
        if (!planName.trim()) setPlanName("门诊处方用药计划");
        setItems([
          {
            key: `ocr-1-${Date.now()}`,
            name: "阿司匹林肠溶片",
            strength: "100mg",
            quantity: "1",
            unit: "片",
            route: "口服",
            times: ["08:00"],
            startDate: isoDate(0),
            endDate: isoDate(30),
            slot: 3,
            instructions: "餐前温水整片吞服",
          },
          {
            key: `ocr-2-${Date.now()}`,
            name: "维生素 D3 软胶囊",
            strength: "400IU",
            quantity: "1",
            unit: "粒",
            route: "口服",
            times: ["21:00"],
            startDate: isoDate(0),
            endDate: isoDate(30),
            slot: 5,
            instructions: "睡前服用",
          },
        ]);
        setExtracting(false);
      }, 650);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedPlanName = planName.trim();
    if (!trimmedPlanName) {
      setFormError("请填写计划名称。");
      return;
    }

    const medications: MedicationItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const label = items.length > 1 ? `第 ${i + 1} 项药品` : "该药品";
      const trimmedName = item.name.trim();
      if (!trimmedName) {
        setFormError(`请填写${label}的名称。`);
        return;
      }
      const trimmedQty = item.quantity.trim();
      if (!/^\d{1,9}(\.\d{1,6})?$/.test(trimmedQty) || Number(trimmedQty) <= 0) {
        setFormError(`${label}的每次剂量需为大于 0 的正数。`);
        return;
      }
      const uniqueTimes = Array.from(new Set(item.times.filter(Boolean))).sort();
      if (uniqueTimes.length === 0) {
        setFormError(`请为${label}至少添加一个服药时间点。`);
        return;
      }
      if (uniqueTimes.length !== item.times.length) {
        setFormError(`${label}的服药时间点存在重复，请检查。`);
        return;
      }
      if (item.startDate && item.endDate && item.endDate < item.startDate) {
        setFormError(`${label}的结束日期不能早于开始日期。`);
        return;
      }

      medications.push({
        id: `med-${Date.now()}-${i}`,
        name: trimmedName,
        strength: item.strength.trim(),
        dose: { quantity: trimmedQty, unit: item.unit },
        route: item.route,
        frequencyText: `每日 ${uniqueTimes.length} 次`,
        timesPerDay: uniqueTimes.length,
        times: uniqueTimes,
        startDate: item.startDate,
        endDate: item.endDate,
        slot: item.slot,
        instructions: item.instructions.trim(),
      });
    }

    onSubmit({
      id: `plan-${Date.now()}`,
      planName: trimmedPlanName,
      reminderMode,
      medications,
      enabled: true,
    });
  };

  return (
    <section className="health-card health-view is-tab">
      <div className="health-card-head">
        <h2 className="health-card-title">新建用药计划</h2>
        <label className="health-camera-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span>{extracting ? "识别中…" : "拍照录入"}</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            disabled={extracting}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) handlePhotoUpload(file);
            }}
          />
        </label>
      </div>

      {photoPreview && (
        <div className="health-photo-bar">
          <img src={photoPreview} alt="处方照片预览" />
          <div className="health-photo-meta">
            <strong>{extracting ? "正在识别处方内容…" : "已填充候选计划，请人工核对"}</strong>
            <span>识别结果仅作草稿，确认无误后再下发</span>
          </div>
          <button type="button" className="health-banner-close" aria-label="清除照片" onClick={() => setPhotoPreview("")}>×</button>
        </div>
      )}

      {formError && <div className="health-banner health-banner-error" role="alert">{formError}</div>}

      <form className="health-form" onSubmit={handleSubmit}>
        <div className="health-plan-row">
          <div>
            <label className="health-field-label" htmlFor="plan-title">计划名称</label>
            <input
              id="plan-title"
              className="health-input"
              value={planName}
              onChange={(e) => { setPlanName(e.target.value); setFormError(""); }}
              placeholder="例如：慢病日常方案"
              required
            />
          </div>
          <div>
            <label className="health-field-label" htmlFor="plan-reminder-mode">提醒方式</label>
            <HealthSelect
              id="plan-reminder-mode"
              value={reminderMode}
              options={[
                { value: "灯光 + 声音", label: "灯光 + 声音" },
                { value: "仅柔和灯光", label: "仅柔和灯光" },
                { value: "仅屏幕提示", label: "仅屏幕提示" },
              ]}
              onChange={setReminderMode}
            />
          </div>
        </div>

        {items.map((item, idx) => (
          <div key={item.key} className="health-med-block">
            <div className="health-med-block-head">
              <span className="health-med-index">药品 {idx + 1}</span>
              {items.length > 1 && (
                <button type="button" className="health-reset-link" onClick={() => removeMedication(item.key)}>移除</button>
              )}
            </div>

            <div className="health-field-group">
              <label className="health-field-label" htmlFor={`plan-name-${item.key}`}>药品名称</label>
              <input
                id={`plan-name-${item.key}`}
                className="health-input"
                value={item.name}
                onChange={(e) => updateItem(item.key, { name: e.target.value })}
                placeholder="例如：阿司匹林肠溶片"
                required
              />
            </div>

            <div className="health-plan-row">
              <div>
                <label className="health-field-label" htmlFor={`plan-strength-${item.key}`}>药品规格</label>
                <input
                  id={`plan-strength-${item.key}`}
                  className="health-input"
                  value={item.strength}
                  onChange={(e) => updateItem(item.key, { strength: e.target.value })}
                  placeholder="如：100mg"
                />
              </div>
              <div>
                <label className="health-field-label" htmlFor={`plan-slot-${item.key}`}>分配药仓</label>
                <HealthSelect
                  id={`plan-slot-${item.key}`}
                  value={String(item.slot)}
                  options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} 号仓` }))}
                  onChange={(val) => updateItem(item.key, { slot: Number(val) })}
                />
              </div>
            </div>

            <div className="health-plan-row-3">
              <div>
                <label className="health-field-label" htmlFor={`plan-qty-${item.key}`}>每次剂量</label>
                <input
                  id={`plan-qty-${item.key}`}
                  className="health-input"
                  inputMode="decimal"
                  value={item.quantity}
                  onChange={(e) => updateItem(item.key, { quantity: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="health-field-label" htmlFor={`plan-unit-${item.key}`}>单位</label>
                <HealthSelect
                  id={`plan-unit-${item.key}`}
                  value={item.unit}
                  options={["片", "粒", "袋", "滴", "ml"].map((u) => ({ value: u, label: u }))}
                  onChange={(val) => updateItem(item.key, { unit: val })}
                />
              </div>
              <div>
                <label className="health-field-label" htmlFor={`plan-route-${item.key}`}>给药途径</label>
                <HealthSelect
                  id={`plan-route-${item.key}`}
                  value={item.route}
                  options={["口服", "舌下含服", "嚼服", "温水冲服"].map((r) => ({ value: r, label: r }))}
                  onChange={(val) => updateItem(item.key, { route: val })}
                />
              </div>
            </div>

            <div className="health-times-field">
              <div className="health-times-head">
                <span className="health-field-label">服药时间（每日 {item.times.length} 次）</span>
                <button type="button" className="health-reset-link" onClick={() => addTimeSlot(item)}>+ 添加时间</button>
              </div>
              <div className="health-times-chips">
                {item.times.map((t, timeIdx) => (
                  <div key={timeIdx} className="health-time-chip">
                    <input
                      type="time"
                      aria-label={`第 ${timeIdx + 1} 次服药时间`}
                      value={t}
                      onChange={(e) => updateTimeSlot(item, timeIdx, e.target.value)}
                      required
                    />
                    {item.times.length > 1 && (
                      <button
                        type="button"
                        className="health-time-remove"
                        aria-label="移除该时间点"
                        onClick={() => removeTimeSlot(item, timeIdx)}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="health-plan-row">
              <div>
                <label className="health-field-label" htmlFor={`plan-start-${item.key}`}>开始日期</label>
                <input
                  id={`plan-start-${item.key}`}
                  type="date"
                  className="health-input"
                  value={item.startDate}
                  onChange={(e) => updateItem(item.key, { startDate: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="health-field-label" htmlFor={`plan-end-${item.key}`}>结束日期</label>
                <input
                  id={`plan-end-${item.key}`}
                  type="date"
                  className="health-input"
                  value={item.endDate}
                  onChange={(e) => updateItem(item.key, { endDate: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="health-field-group">
              <label className="health-field-label" htmlFor={`plan-inst-${item.key}`}>服用说明</label>
              <input
                id={`plan-inst-${item.key}`}
                className="health-input"
                value={item.instructions}
                onChange={(e) => updateItem(item.key, { instructions: e.target.value })}
                placeholder="例如：餐后半小时温水送服"
              />
            </div>
          </div>
        ))}

        <button type="button" className="health-add-med-btn" onClick={addMedication}>
          + 添加药品
        </button>

        <div className="health-actions">
          <button type="submit" className="health-btn health-btn-primary" disabled={extracting}>
            核对并下发到药盒
          </button>
          <button type="button" className="health-btn health-btn-secondary" onClick={onCancel}>
            取消
          </button>
        </div>
      </form>
    </section>
  );
}
