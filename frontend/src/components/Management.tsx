import {
  MAX_SLOT_PILLS,
  medicineCatalog,
  medicineKinds,
  slotIds,
  type DemoAction,
  type DemoState,
  type MedicineKind,
} from "../device/model";

type Props = {
  state: DemoState;
  onAction: (action: DemoAction) => void;
  syncAvailable: boolean;
  linked: boolean;
  onLinkChange: (linked: boolean) => void;
};

export function Management({ state, onAction, syncAvailable, linked, onLinkChange }: Props) {
  const slot = state.slots[state.selected];
  const medicine = slot.medicine ? medicineCatalog[slot.medicine] : null;

  return (
    <div className="management">
      <header className="management-header">
        <div className="management-brand"><span className="brand-mark" aria-hidden="true">+</span><span>智能药盒 <small>管理端</small></span></div>
        <div className="header-context"><span>当前用药人：未选择</span><span>未登录</span></div>
      </header>
      <main className="management-main" id="main">
        <div className="page-heading">
          <div><h1>设备管理</h1><p>在这里查看药盒状态和操作药仓。</p></div>
        </div>
        <div className="demo-banner" role="note"><strong>本地演示</strong><span>{syncAvailable ? "当前未连接账号或真实设备。操作仅影响同一浏览器中同时打开的本地演示页面。" : "当前未连接账号或真实设备；浏览器本地同步不可用，操作只影响当前页面。"}</span></div>
        {!linked ? (
          <section className="empty-device" aria-labelledby="empty-title">
            <div className="empty-illustration" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>
            <div className="empty-copy"><h2 id="empty-title">先关联演示药盒</h2><p>关联后可以查看六个药仓，体验开合和装填操作。此操作不会绑定真实设备或保存到账号。</p><button className="primary-button" onClick={() => onLinkChange(true)}>关联本地演示药盒</button><p className="subtle">真实设备绑定与远程控制功能尚未接入。</p></div>
          </section>
        ) : (
          <>
            <section className="device-summary" aria-labelledby="device-title">
              <div><div className="device-title-row"><h2 id="device-title">虚拟六仓药盒</h2><span className="status-label">本地演示</span></div><p>仅关联当前页面 · 未连接真实设备</p></div>
              <button className="text-button" onClick={() => onLinkChange(false)}>解除演示关联</button>
            </section>
            <div className="device-layout">
              <section className="slots-section" aria-labelledby="slots-title">
                <div className="section-heading"><div><h2 id="slots-title">药仓状态</h2><p>选择药仓，查看和调整演示状态。</p></div><span>两排六仓</span></div>
                <div className="slot-grid">
                  {slotIds.map((id) => {
                    const item = state.slots[id];
                    return <button key={id} className="slot-card" aria-pressed={state.selected === id} onClick={() => onAction({ type: "select", slot: id })}>
                      <span className="slot-top"><strong>{id} 号仓</strong><span>{item.open ? "已打开" : "已合盖"}</span></span>
                      <span className="slot-medicine">{item.medicine ? medicineCatalog[item.medicine].name : "未装药"}</span>
                      <span className="slot-count">{item.pills.length} 粒{item.confirmed ? " · 已确认演示" : ""}</span>
                    </button>;
                  })}
                </div>
                <p className="slot-help">药品和数量均为合成示例，不代表真实库存或医嘱。</p>
              </section>
              <section className="control-section" aria-labelledby="control-title">
                <div className="control-heading"><div><h2 id="control-title">{state.selected} 号仓操作</h2><p>{slot.open ? "仓盖已打开" : "仓盖已合上"}</p></div><span className="status-label neutral">演示操作</span></div>
                <button className="primary-button full-button" onClick={() => onAction({ type: "toggle", slot: state.selected })}>{slot.open ? "合上仓盖" : "打开仓盖"}</button>
                <div className="control-divider"></div>
                <h3>模拟装填</h3><p className="control-description">选择演示药物并调整数量，每仓最多 {MAX_SLOT_PILLS} 粒。</p>
                <label className="field-label" htmlFor="demo-medicine">演示药物</label>
                <select id="demo-medicine" value={slot.medicine ?? ""} onChange={(event) => {
                  const next = event.target.value as MedicineKind | "";
                  onAction({ type: "configureSlot", slot: state.selected, medicine: next || null, count: next ? Math.max(1, slot.pills.length) : 0 });
                }}><option value="">未指定药物</option>{medicineKinds.map((kind) => <option key={kind} value={kind}>{medicineCatalog[kind].name}</option>)}</select>
                <div className="quantity-row"><span>数量</span><div className="quantity-control"><button aria-label="减少一粒" disabled={!medicine || slot.pills.length === 0} onClick={() => onAction({ type: "configureSlot", slot: state.selected, medicine: slot.medicine, count: slot.pills.length - 1 })}>−</button><output aria-live="polite">{slot.pills.length} 粒</output><button aria-label="增加一粒" disabled={!medicine || slot.pills.length >= MAX_SLOT_PILLS} onClick={() => onAction({ type: "configureSlot", slot: state.selected, medicine: slot.medicine, count: slot.pills.length + 1 })}>+</button></div></div>
                <p className="action-feedback" role="status">{state.notice}</p>
              </section>
            </div>
            <p className="management-footnote">演示中的开合与装填不会生成取药记录，也不代表实际服药。</p>
          </>
        )}
      </main>
    </div>
  );
}
