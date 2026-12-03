import { useState } from "react";
import { publishDemo, queryDemo } from "../services/demoIntake";
import type { DemoRecord } from "../services/demoIntake";

const labels = {
  QUEUED: "等待设备应用",
  EXPIRED: "下发时段已结束",
  APPLIED: "设备已应用，未查到取药确认",
  INTAKE_CONFIRMED: "已记录取药确认",
};

export function DemoIntakePanel({
  connect,
  online,
}: {
  connect: (token: string) => void;
  online: boolean;
}) {
  const [deviceToken, setDeviceToken] = useState("");
  const [admin, setAdmin] = useState("");
  const [slot, setSlot] = useState(2);
  const [reviewed, setReviewed] = useState(false);
  const [status, setStatus] = useState("");
  const [records, setRecords] = useState<DemoRecord[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: "publish" | "query") => {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      if (action === "publish") {
        await publishDemo(admin, slot, reviewed);
        setReviewed(false);
        setStatus("模拟计划已进入下发队列；约 15 秒后查看目标仓提醒。");
      }
      setRecords(await queryDemo(admin));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "演示请求失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="demo-panel" aria-labelledby="demo-panel-title">
      <h2 id="demo-panel-title">联网闭环演示</h2>
      <p>仅使用模拟物与合成数据，不用于实际用药。取药确认不等同于服药。</p>
      <div className="demo-fields">
        <label>
          设备令牌
          <input
            type="password"
            autoComplete="off"
            value={deviceToken}
            onChange={(e) => setDeviceToken(e.target.value)}
          />
        </label>
        <button disabled={!deviceToken} onClick={() => connect(deviceToken)}>
          连接模拟药盒
        </button>
        <label>
          操作员令牌
          <input
            type="password"
            autoComplete="off"
            value={admin}
            onChange={(e) => setAdmin(e.target.value)}
          />
        </label>
        <label>
          模拟目标仓
          <select
            value={slot}
            onChange={(e) => {
              setSlot(Number(e.target.value));
              setReviewed(false);
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <option key={i} value={i}>
                {i} 号仓
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        <label>
          <input
            type="checkbox"
            checked={reviewed}
            onChange={(e) => setReviewed(e.target.checked)}
          />
          我已核对：{slot} 号仓装有模拟物，本次仅演示取出 1 片模拟物
        </label>
      </p>
      <div className="demo-fields">
        <button
          disabled={!online || !admin || !reviewed || busy}
          onClick={() => void run("publish")}
        >
          下发模拟计划
        </button>
        <button disabled={!admin || busy} onClick={() => void run("query")}>
          刷新后台记录
        </button>
      </div>
      <p role="status">{status}</p>
      {records !== null &&
        (records.length ? (
          <ul aria-label="服务端记录">
            {records.map((record) => (
              <li key={record.planId}>
                {record.slot} 号仓 · {labels[record.status]} · 计划{" "}
                {record.planId.slice(0, 8)}
                {record.confirmedAt && (
                  <>
                    {" "}
                    · 确认{" "}
                    {new Date(record.confirmedAt).toLocaleString("zh-CN", {
                      timeZone: "Asia/Shanghai",
                    })}
                    （北京时间）
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>后台暂无模拟计划或取药记录。</p>
        ))}
    </section>
  );
}
