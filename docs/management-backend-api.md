# 新版管理端后端接口

对应前端提交 `164c6af`。管理端持久化使用 MyBatis-Plus Mapper。本轮只修改后端和技术文档；`ManagementApp.tsx`、`MedicationPlanForm.tsx` 目前仍使用本地演示状态，尚未调用这些新增接口。以下为已落地源码的契约，尚未运行格式化、编译、测试、迁移或端到端联调。

## 共同约定

- 非 `local` profile，沿用 `Authorization: Bearer <账号令牌>`；身份只取认证上下文，每次查询、写入和幂等重放均核对当前功能权限与患者归属。
- 路径前缀 `/api/v1/patients/{patientId}`，`patientId` 是 `/auth/me` 返回的授权对象 UUID。
- 所有响应 `Cache-Control: no-store`。错误为 `{ "code": "REVISION_CONFLICT", "traceId": "..." }`；400 输入/业务条件错误，401 会话/账号失效，403 权限拒绝，404 对象不存在，409 版本/绑定/幂等冲突，503 存储不可用。未知错误返回 500 / `INTERNAL_ERROR`，不返回内部异常。
- 计划写入与关注事项处理要求 `Idempotency-Key`，格式 `[A-Za-z0-9_-]{1,128}`，推荐 UUID。网络结果未知时用相同键和相同请求重试；修改请求须换键。成功结果持久化，异内容或异对象复用同键拒绝；失效权限不能靠旧键重放绕过。
- 日期 `YYYY-MM-DD`、每日时间 `HH:mm`，请求明确 IANA 时区（如 `Asia/Shanghai`）。事件/任务时间为 UTC Instant，剂量/余量采用十进制字符串，不用浮点计量。

## 路由与权限

| 方法 | 相对路径 | 权限 | 作用 |
| --- | --- | --- | --- |
| GET | `/plans` | `plan.read` | 全部当前方案和排期修订号 |
| POST | `/plans` | `plan.manage` | 人工核对后保存新方案；可同时发布聚合快照 |
| POST | `/plans/{planId}/enabled` | `plan.manage` | 创建不可变启停修订；有发布历史时必须同时发布 |
| POST | `/schedule/publish` | `plan.manage` | 发布当前所有启用方案的完整聚合快照 |
| GET | `/reminders` | `device.read` | 服务端提醒偏好 |
| POST | `/reminders` | `device.manage` | 按预期修订号保存偏好 |
| GET | `/attention` | `event.read` | 可见关注事项（最多 100 条；`hasMore` 指示截断） |
| POST | `/attention/{issueId}/actions` | `event.manage` | 解决或暂缓事项 |
| GET | `/today?timezone=Asia%2FShanghai` | `task.read` | 今日已发布任务数及数据可用状态 |
| GET | `/charts?timezone=Asia%2FShanghai&range=7d` | `report.read`、`task.read` | 7/30 个自然日的已发布任务序列 |
| GET | `/inventory` | `device.read` | 六仓余量的可用状态 |

V11 新增 `event.manage` 并仅默认授予 `MANAGER`；普通用户保持只读子集。前端按钮可以按权限隐藏/禁用，后端仍独立校验。

## 计划保存、启停与发布

`POST /plans` 的合成示例：

```json
{
  "planName": "合成演示方案",
  "reminderMode": "灯光 + 声音",
  "timezone": "Asia/Shanghai",
  "reviewed": true,
  "medications": [{
    "name": "合成示例药品",
    "strength": "示例规格",
    "dose": { "quantity": "1", "unit": "片" },
    "route": "口服",
    "timesPerDay": 2,
    "times": ["08:00", "19:00"],
    "startDate": "2026-12-04",
    "endDate": "2026-12-31",
    "slot": 1,
    "instructions": "合成说明，非用药建议",
    "medicineKind": "tablet"
  }],
  "target": { "deviceId": "synthetic-box", "bindingEpoch": 1 }
}
```

`target` 可省略，此时只保存、返回 `NOT_PUBLISHED`，不产生设备命令。`reviewed` 必须为 true，它表示当前有权操作者的人工核对声明，不是服务端相信前端自报角色，也不允许 AI 调用此字段自动发布。

服务端生成计划和药品 UUID，忽略前端临时 `id`；`frequencyText` 由真实时点数重新生成。返回形状：

```text
{
  state: {
    scheduleId, scheduleRevision, timezone,
    plans: [{ id, revision, planName, reminderMode, medications, enabled }],
    deliveryStatus: "NOT_PUBLISHED" | "QUEUED"
  },
  changedPlanId: UUID | null,
  publication: null | { commandId, deviceId, bindingEpoch, planVersion, status: "QUEUED", expiresAt }
}
```

`GET /plans` 直接返回 `state` 形状。尚无方案时 `scheduleId/timezone` 为 null，`scheduleRevision=0`，列表为空。排期时区首次创建后保持不变；不能在同一排期混用时区。

`POST /plans/{planId}/enabled`：

```json
{ "expectedRevision": 1, "enabled": false, "target": { "deviceId": "synthetic-box", "bindingEpoch": 1 } }
```

`POST /schedule/publish`：

```json
{ "expectedScheduleRevision": 2, "target": { "deviceId": "synthetic-box", "bindingEpoch": 1 } }
```

并发过期返回 `REVISION_CONFLICT`，前端重新读取后再由用户决定。已经有发布记录的排期不接受无 `target` 的新建/启停，防止页面显示暂停但设备保留旧快照；绑定变化返回 `BINDING_CHANGED`。单次请求是一个事务：核对授权、锁排期、追加修订、锁当前设备并核对绑定历史、分配设备纪元版本、保存计划/任务和 outbox、保存幂等结果，任一步失败整体回滚。

发布汇总所有启用方案；不同方案不会分别发送 `REPLACE` 而覆盖对方。同仓多药品日期重叠时返回 `SLOT_CONFLICT`。全部暂停或没有未来任务时发布空任务 `PAUSE`。暂停/恢复不覆盖旧快照，不重置设备版本。任务 ID 按方案/药品/UTC 时刻稳定生成，批次 ID 按排期/时刻生成；同次提醒的多药品共用批次。

校验上限：每人 20 个方案、每方案 1–6 项药品、每药每日 1–24 个不重复时点、日期跨度不超过 366 天、发布最多生成 5000 项任务、结束日期不得晚于当前计划时区日期后 366 天。剂量格式与前端一致（最多 9 位整数、6 位小数且大于零）；单位限定片/粒/袋/滴/ml。夏令时不存在或重复的本地时刻返回 `AMBIGUOUS_SCHEDULE_TIME`，不会悄悄平移。

### 设备发布的额外字段与真实边界

新版表单目前缺少 `medicineKind`。保存时可留空；下发到当前六类虚拟药品前必须由用户明确选择 `tablet/capsule/oval/softgel/triangle/pinkTablet`，否则返回 `MEDICINE_KIND_REQUIRED`。不会根据真实药名推测虚拟形状。当前仿真只接受对应片/粒单位和每次不超过 6 的正整数，其他剂型/剂量可保存，发布返回 `UNSUPPORTED_DEVICE_MEDICATION`；这是设备仿真边界，不是临床剂量规则。

当前 WS 处理器只发送欢迎帧并响应 PING，尚无 outbox 分发器、PLAN_ACK 入账和设备事件入账。本轮持久化发布到 outbox，**QUEUED 仅证明入队**；`deliveryStatus` 表达这份排期修订的入队历史，不证明当前绑定仍相同、命令未过期、设备在线或已经执行。命令 10 分钟有效，后续分发器必须处理过期/重连对账，不能直接发送过期行。

## 提醒偏好

`GET /reminders` 返回 `{ revision, lightReminder, soundReminder, deliveryStatus }`。

- 尚未配置：`revision=0`、两项默认 true、`deliveryStatus=NOT_CONFIGURED`；这只是服务端默认偏好。
- `POST /reminders` 请求 `{ "expectedRevision": 0, "lightReminder": true, "soundReminder": false }`。
- 成功修订号加一，状态为 `SAVED_NOT_APPLIED`；过期修订返回 409。

当前协议没有独立“设备设置已应用”命令/回执，本轮不新增未商定的配置消息。计划的 `reminderMode` 和全局提醒偏好均已保存，尚未接入设备提醒调度；前端应提示“已保存提醒偏好”，不能提示药盒声音已经切换。

## 关注事项与真实统计

`GET /attention` 返回 `{ items, hasMore, dataStatus, reason }`。事项包含 `id/revision/slot/level/title/detail/status/snoozedUntil/occurredAt/countsAsDose`；`countsAsDose` 始终 false。

处理请求 `{ "expectedRevision": 0, "action": "RESOLVE" }` 或 `"SNOOZE"`。服务端追加处置业务记录并更新事项投影；暂缓 30 分钟后查询再次可见，不需要浏览器定时器保持运行。处理已解决事项返回 `ISSUE_ALREADY_RESOLVED`；同键重试返回原处置结果。没有客户端创建关注事项的端点，事项只能来自受信业务入账链路；当前未接入该生产链路，不写入示例异常。

解决/暂缓都不能增加 `confirmedDoses`、扣库存或证明服药。当前设备数据链路未完成，关注事项查询返回 `dataStatus=UNAVAILABLE`，空列表不能显示成“确认没有异常”。

`GET /today` 返回当前时区日期、`asOf`、真实已发布 `totalDailyDoses`；`confirmedDoses/pendingDoses` 为 null。任务来自服务端已发布快照的生效区间，重复修订的相同任务去重；它表示服务端排期，不代表设备已经应用。

`GET /charts` 支持 `range=7d/30d`，包括今天并按日期升序返回恰好 7/30 个自然日：

```text
{
  range, timezone, asOf,
  series: [{ date, plannedDoses, confirmedDoses: null, rate: null }],
  onTimeRate: null, consecutiveDays: null, pendingVerification: null,
  dataStatus: "UNAVAILABLE", reason: "DEVICE_CONFIRMATION_NOT_CONNECTED"
}
```

没有确认和同步完整性证据时不计算服药率、连续达标或漏服数，不把无任务日改成 100%。前端需展示“暂无可核实数据”或 `—`，不能用 `null ?? 0` 冒充统计结果。

`GET /inventory` 返回固定 1–6 仓；每仓 `name/remain/max/unit` 为 null，`dataStatus=UNKNOWN`；总体 `UNAVAILABLE/INVENTORY_NOT_CONNECTED`。没有遥测/领用链路就不推断空仓、低余量或 30 粒容量。

## 前端对接清单

1. 新增 API 调用，替换 `INITIAL_PLANS/INITIAL_EVENTS/TOTAL_DAILY_DOSES/WEEK_ADHERENCE/MONTH_ADHERENCE/SLOT_INVENTORY`；切换账号或患者后清除旧状态并忽略旧请求响应。
2. 表单补 `timezone/reviewed/medicineKind`，使用后端返回的 UUID 和 revision；保存与入队的文案区分，移除本地直接提示“已下发”。
3. 事件侧滑操作等待接口成功后移除；失败保留事项并允许重试。每次操作生成稳定键，移除 `resolveEvent` 中增加确认次数的逻辑。
4. 启停和提醒开关使用预期修订号；403 禁止操作，409 刷新后由用户决定，401 清会话，未知结果用原键查询式重试。
5. 图表、今日环和六仓卡处理 null 与 UNAVAILABLE，不拼接成 `null%` 或显示为零/空仓。
6. 当前拍照录入是 `setTimeout` 填入固定药品，没有真实 OCR。本轮未开放图像识别端点；现有 Agent 入口仅用于 local/loopback 文本候选提取。前端应停用或明确标为演示，不可显示真实识别成功。头像和默认患者仍是本地偏好，本轮未新增上传或跨设备同步。

## 迁移和验证

V10 追加排期、不可变方案修订、持久化幂等结果、计划任务、提醒偏好及 plan_version 归属字段，V11 追加关注事项/处置业务表与处置权限；不改 V1–V9，不创建外键或数据库日志表，不预置患者、计划、异常和健康数据。

新增 `ManagementSchedulePolicyTest`、`ManagementBackendIntegrationTest` 和患者路由的认证过滤器测试源码，覆盖精度/时区、幂等、不可变暂停、绑定冲突、撤权后重试、outbox 失败回滚、暂缓到期和未知数据。本轮未执行测试或迁移；按照项目规约，准备推送/PR 时集中格式化改动 Java 源码并跑必要轻量检查，完整验证交给 CI。
