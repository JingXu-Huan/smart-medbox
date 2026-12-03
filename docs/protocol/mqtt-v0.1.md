# MQTT 主题协议 v0.1

状态：设计基线，尚未完成业务联调。通信采用 MQTT 5.0，JSON UTF-8，时间采用 RFC 3339 UTC。以下恰好六个主题；不在本版定义其他业务主题。

## 主题目录

| Topic | 发布方 → 订阅方 | 用途 | QoS | retain |
| --- | --- | --- | --- | --- |
| `medbox/{id}/cmd/plan` | 服务端 → 药盒 | 下发人工核对后的计划快照，或暂停计划 | 1 | false |
| `medbox/{id}/cmd/remind` | 服务端 → 药盒 | 指定任务的即时提醒，不创建医嘱 | 1 | false |
| `medbox/{id}/event/ack` | 药盒 → 服务端 | 计划应用结果及拒绝原因 | 1 | false |
| `medbox/{id}/event/intake` | 药盒 → 服务端 | 本人在设备界面提交的取药确认 | 1 | false |
| `medbox/{id}/event/device` | 药盒 → 服务端 | 开盖、合盖、提醒、故障、时钟异常等事实事件 | 1 | false |
| `medbox/{id}/state/online` | 药盒／EMQX 遗嘱 → 服务端 | 双方可见的连接状态快照 | 1 | true |

`{id}` 是服务端分配的稳定设备标识，仅允许 `[A-Za-z0-9_-]{1,64}`，禁止 `/`、`+`、`#`、空白和个人信息。虚拟与实体设备遵循相同命名，不能同时使用同一设备身份在线。

“双向状态”表示双方可读取状态。药盒连接成功后发布 online=true；优雅断开前发布 false；异常断开由 EMQX 发布预设 LWT。服务端不主动发布 online=true。服务端可用性与设备连通性不混在此主题。

## 公共消息信封

```json
{
  "schemaVersion": "1.0",
  "type": "PLAN_COMMAND",
  "messageId": "00000000-0000-4000-8000-000000000001",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-11-30T00:00:00Z",
  "connectionId": "00000000-0000-4000-8000-000000000002",
  "data": {}
}
```

`messageId` 是产生时持久化的 UUID；重试及离线重放沿用原 ID。`connectionId` 标识消息产生时的连接会话；重放不改写它。服务端命令的该字段填 null，表示不绑定某次网络连接。设备身份取自认证上下文并与 topic、payload 三方比对，不能只相信 deviceId 字段。

业务事件另带 `eventSeq`，它是设备持久化单调序号。服务端保存 occurredAt 与 receivedAt，前者不能用来覆盖后者或跳过鉴权。LWT 的 occurredAt 为 null，因为连接建立时无法预知断开时间。

## 各主题数据

### cmd/plan

`type=PLAN_COMMAND`，必填 expiresAt、data.bindingEpoch、planId、planVersion、action、effectiveAt、validUntil、timezone、tasks。action 为 REPLACE 或 PAUSE；PAUSE 的 tasks 为空，版本仍递增。任务至少包括 taskId、slot（1–6）、scheduledAt、windowEnd、quantity、unit。quantity 为十进制字符串且必须大于 0，unit 不得省略。所有任务必须在计划有效区间内，窗口结束时间不早于计划时间。

```json
{
  "schemaVersion": "1.0", "type": "PLAN_COMMAND",
  "messageId": "00000000-0000-4000-8000-000000000001",
  "deviceId": "demo-box-01", "connectionId": null,
  "occurredAt": "2026-11-30T00:00:00Z", "expiresAt": "2026-11-30T00:10:00Z",
  "data": {
    "bindingEpoch": 1, "planId": "synthetic-plan-01", "planVersion": 1,
    "action": "REPLACE", "effectiveAt": "2026-11-30T00:00:00Z",
    "validUntil": "2026-12-01T00:00:00Z", "timezone": "Asia/Shanghai",
    "tasks": [{"taskId":"synthetic-task-01","slot":2,"scheduledAt":"2026-11-30T00:05:00Z","windowEnd":"2026-11-30T00:35:00Z","quantity":"1","unit":"片"}]
  }
}
```

这是合成通信样例，不是医嘱。MQTT Message Expiry Interval 取 expiresAt 剩余秒数；设备还须校验 payload 有效期。计划不 retain；重连后由服务端对账并重发当前快照。同一绑定纪元中版本严格递增；换绑递增 bindingEpoch 并撤销旧凭据。重复 ID 返回原结果，同 ID 不同内容拒绝并审计。低版本、过期、未装药确认、非法仓号或时钟异常不得触发动作。

新版本应用后取消旧版尚未触发任务，保留已发生事件。已有任务不因重发再开仓。离线端无法立刻获知服务端刚刚撤销的计划，界面必须说明此同步窗口，并提供盒端本地暂停；不能声称离线撤销即时生效。

### cmd/remind

`type=REMIND_COMMAND`，必填 expiresAt，data 包含 bindingEpoch、planId、planVersion、taskId、slot。仅对应已应用且仍有效的任务；提示内容由设备根据核对后计划生成，避免通过消息任意注入医嘱。重复命令不重复提醒。已取消、已确认或过期任务不执行；该主题不独立触发额外开仓，自动开仓仍由本地任务调度去重控制。

### event/ack

`type=PLAN_ACK`，data 包含 commandId（关联 PLAN_COMMAND 的 messageId）、bindingEpoch、planId、planVersion、result、reasonCode。result 仅为 APPLIED 或 REJECTED；失败时必须有 reasonCode，如 EXPIRED、STALE_VERSION、INVALID_TASK、CLOCK_UNTRUSTED。APPLIED 表示校验完成、计划已持久化且调度已切换；收到消息不够。它不是取药确认，也不是服务端对上行事件的入账回执。

### event/intake

`type=INTAKE_CONFIRMED`，必填 eventSeq；data 包含 bindingEpoch、planId、planVersion、taskId、slot、quantity、unit、source=DEVICE_SELF。此事件只记录本地本人确认；监护人的网页代录经鉴权业务 API 提交，source=GUARDIAN_PROXY，不能冒充设备本人操作。数量与任务偏差进入人工复核，不自动改医嘱。更正采用追加记录，保留被更正记录及来源。

### event/device

`type=DEVICE_EVENT`，必填 eventSeq；data 包含 bindingEpoch、kind、planId、planVersion、taskId、slot、errorCode。kind 限 REMINDER_STARTED、LID_OPENED、LID_CLOSED、DEVICE_FAULT、CLOCK_UNTRUSTED、LOCAL_PAUSED。无任务的设备级故障可将任务相关字段置 null。实际开盖成功才发 LID_OPENED；开盖失败用 DEVICE_FAULT。不能依据此主题扣库存或直接认定服药。

### state/online

`type=ONLINE_STATE`，data 包含 online（布尔）、reason（CONNECTED／GRACEFUL_DISCONNECT／WILL）、bindingEpoch。连接时设置 QoS 1、retain=true 的遗嘱，online=false、reason=WILL、occurredAt=null；成功连接后以新的 messageId 发布 online=true。连接 ID 写入两条消息并保持一致。

建议初始 Keep Alive 为 30 秒、Will Delay 为 0 秒。遗嘱发布时间由 Broker 判断连接失效后决定，不等于拔网线时刻；服务端另记 observedAt。retained 在线消息只是最后快照，不是持续可达的证明；服务重启后需对账，过期状态显示“未知／待核实”。旧 connectionId 的离线事件不得覆盖已确认的新连接状态。在线状态只表示到 Broker 的设备链路，不表示后端、任务处理或数据库正常。

## 可靠性及权限

- 所有业务采用 QoS 1，允许重复投递；通过设备 ID + messageId 唯一键保证重复事件只入账一次。同一任务重复确认不得再次扣库存。旧版本迟到事实事件保留并关联历史任务，不因当前计划不同而丢弃。
- 命令设置有效期；事件补传不以命令有效期丢弃。设备缓存已应用计划与待同步事件，时钟异常或存储失败时暂停自动动作并显示故障。
- **本版尚未定义事件业务入账确认通道**。六主题中只有药盒→服务端的计划回执，不能反向使用 event/ack。未来单独决策新增业务确认主题或提供鉴权 HTTPS 确认接口；实现前不能仅凭 PUBACK 删除本地事件，不能宣称补传闭环已完成。
- 设备只可订阅自己的两个 cmd 与 state 主题，发布自己的三个 event 和 state 主题。不得订阅通配符或访问其他设备；服务身份才可订阅 `medbox/+/event/+` 和 `medbox/+/state/online`。
- 正式浏览器连接使用 WSS，实体设备使用 TLS；凭据与绑定关系由服务端签发和撤销。管理端不使用设备凭据代办，外部模型不接触 Broker 凭据。

## 依据

- [OASIS MQTT Version 5.0 标准](https://docs.oasis-open.org/mqtt/mqtt/v5.0/os/mqtt-v5.0-os.html)：QoS、保留消息、遗嘱、过期及会话。
- [EMQX 认证](https://docs.emqx.com/en/emqx/latest/guides/access-control/authn/authn.html)与[授权](https://docs.emqx.com/en/emqx/latest/guides/access-control/authz/http.html)。

## 合成闭环子集

显式启用 `demo` 时，仅连接固定模拟身份并使用 `cmd/plan`、`event/ack`、`event/intake` 三个现有主题。未改变正式协议，不新增主题。其余主题、离线补传、计划拒绝原因回执和正式业务确认通道不属此切片。服务端继续等待设备 APPLIED，Broker PUBACK 只记录传输层接收；后台查询以取药记录表为准。
