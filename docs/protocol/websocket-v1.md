# 虚拟药盒 WebSocket 通信协议 v1.0

状态：设备 JWT 认证/续期和按设备绑定纪元递增的计划版本规则已定稿；其他业务字段及异常处理仍在细化。现有前端为原型，尚未落实本次规则；Spring Boot WebSocket 服务端尚未实现和联调。  
通信方式：**虚拟设备端直连 Spring Boot WebSocket**（替换原 EMQX / MQTT 5.0 链路），编码为 JSON UTF-8，时间统一采用 RFC 3339 UTC，排期保留 IANA 时区字符串（如 `Asia/Shanghai`）。

---

## 1. 连接端点与建连对账

- **端点**：`ws://{host}/ws/device/{deviceId}`（生产环境 `wss://`）
- **设备标识约束**：`deviceId` 必须匹配 `^[A-Za-z0-9_-]{1,64}$`，禁止包含个人信息或路径分隔符。
- **鉴权目标**：设备使用独立 JWT（72 小时有效，HS256）。按已敲定的 [后端交接文档](../handoff-pairing-backend.md) 与 V8 实现，当前服务端支持通过 `POST /api/v1/device/ws-ticket` 以 `Bearer <deviceJwt>` 换取 **30 秒一次性握手票据**，并在浏览器 `WebSocket` 子协议（`Sec-WebSocket-Protocol: medbox.v1, medbox.ticket.<ticket>`）中携带，严禁将 JWT 或票据放入 URL 查询参数或日志；握手消费票据并校验 `device_auth_session` 与当前绑定一致后下发 `SESSION_WELCOME`。JWT 续期走 `POST /api/v1/device/token/refresh`（共用同一 `sid`）；绑定变更、解绑或禁用立即撤销 `device_auth_session` 并强制断开旧连接。详见 [设备鉴权设计](../device-authentication-design.md)。
- **建连对账时序**：
  1. WebSocket 握手只建立未认证连接；客户端发送 `AUTH` 首帧并通过认证后，服务端先发送 `AUTH_OK`，再下发 `SESSION_WELCOME`（分配 `connectionId`、当前 `bindingEpoch`、`serverTime` 与 `latestPlanVersion`）。认证前不发送受保护业务数据。
  2. 虚拟设备校对时钟后，立即上报：
     - `DEVICE_STATUS`（在线与运行态快照）
     - `SLOT_TELEMETRY`（`trigger = "INITIAL_SYNC"`，`isFullSnapshot = true`，上报 1–6 号仓当前数量与重量）
     - 若存在本地缓存计划，上报 `PLAN_PROGRESS_SYNC`；并按 `eventSeq` 顺序补传未收到 `SERVER_ACK` 的离线事件队列。
  3. 服务端比对设备 `appliedPlanVersion` 与最新已发布版本，若不一致则下发 `PLAN_COMMAND`（`changeType = "INITIAL_SYNC"`）。
  4. 双方每隔 30 秒通过 `PING` / `PONG` 保活并监测时钟漂移。

---

## 2. 内置固定药品目录（首版写死）

当前阶段为支持虚拟配药，前端暂时固定以下 6 种模拟药品及默认单粒克重（与前端 [model.ts](../../frontend/src/device/model.ts) 保持一致）；这是用户确认的阶段性例外，不代表真实药品目录或真实称量。业务计划及其任务仍由服务端提供。仓位实际模拟单粒重量须按初始化流程校准；默认克重仅用于驱动仿真测量，不替代校准记录：

| `medicineKind` | `medicineName` | 默认单位 `unit` | 单粒克重 `unitWeightGrams` | 单仓上限 |
| --- | --- | --- | --- | --- |
| `"tablet"` | 白色药片 | `"片"` | `"0.5"` | 6 |
| `"capsule"` | 双色胶囊 | `"粒"` | `"0.8"` | 6 |
| `"oval"` | 绿色包衣片 | `"片"` | `"0.3"` | 6 |
| `"softgel"` | 琥珀软胶囊 | `"粒"` | `"1.0"` | 6 |
| `"triangle"` | 蓝灰缓释片 | `"片"` | `"0.6"` | 6 |
| `"pinkTablet"` | 粉色糖衣片 | `"片"` | `"0.4"` | 6 |

> **精度约束**：仓内总克重 `weightGrams` 按 0.1g 整数累加后格式化为十进制字符串（如 `"1.0"`），服药剂量 `quantity` 使用十进制正数字符串 + 显式 `unit`，禁止用浮点直接参与账务运算。

---

## 3. 公共消息信封 `WsMessage<TType, TData>`

```json
{
  "schemaVersion": "1.0",
  "type": "PLAN_COMMAND",
  "messageId": "00000000-0000-4000-8000-000000000001",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T08:00:00Z",
  "connectionId": null,
  "expiresAt": "2026-12-03T08:10:00Z",
  "data": {}
}
```

| 字段 | 类型 | 约束与说明 |
| --- | --- | --- |
| `schemaVersion` | `"1.0"` | 固定协议版本 |
| `type` | `string` | 消息路由类型，取代原 MQTT Topic |
| `messageId` | `string (UUID)` | 产生时持久化，重试与离线重放保持不变，作为传输幂等键 |
| `deviceId` | `string` | 设备唯一 ID，须与认证上下文一致 |
| `occurredAt` | `string` | 事件/命令产生时间（RFC 3339 UTC） |
| `connectionId` | `string \| null` | 事件产生时设备的原连接 UUID；事件离线产生时为 null；补传保留原值。服务端另外从当前握手上下文记录本次接收连接 ID，不信任设备填报的接收连接。服务端下行命令填 null |
| `eventSeq` | `number?` | 所有需要可靠补传的设备业务上行必填；按 `(deviceId, bindingEpoch)` 持久化单调递增，换绑进入新纪元后从 1 开始，重发保持原值 |
| `expiresAt` | `string?` | 服务端下行命令（`PLAN_COMMAND`、`REMIND_COMMAND`）必填，设备拒收过期命令 |
| `data` | `TData` | 各类型具体业务载荷 |

---

## 4. 消息类型清单

### 4.1 服务端 → 虚拟设备（下行）

| `type` | 用途 | 核心字段 |
| --- | --- | --- |
| `SESSION_WELCOME` | 建连确认、校时与版本对账 | `connectionId`, `bindingEpoch`, `serverTime`, `latestPlanId`, `latestPlanVersion` |
| `PLAN_COMMAND` | 用药计划下发与变更（新建/修改/暂停/恢复/取消） | `bindingEpoch`, `planId`, `planVersion`, `previousVersion`, `action`, `changeType`, `changeSummary`, `title`, `effectiveAt`, `validUntil`, `timezone`, `tasks[]` |
| `REMIND_COMMAND` | 用药提醒（到点/重复/监护人手动提醒） | `bindingEpoch`, `planId`, `planVersion`, `taskId`, `slot`, `trigger`, `scheduledAt`, `windowEnd`, `repeatIndex`, `autoOpenLid`, `playSound` |
| `GUARDIAN_MESSAGE` | 监护人留言（文本/可选语音） | `bindingEpoch`, `guardianMessageId`, `senderId`, `senderName`, `kind`, `textContent`, `audioUrl`, `audioDurationSec`, `priority`, `requireAck`, `relatedTaskId`, `createdAt`, `displayUntil` |
| `SERVER_ACK` | 设备业务上行的服务端处理回执 | `ackMessageId`, `status (ACCEPTED \| DUPLICATE \| REJECTED)`, `reasonCode` |

### 4.2 虚拟设备 → 服务端（上行）

| `type` | 用途 | 核心字段 |
| --- | --- | --- |
| `PLAN_ACK` | 计划应用/拒绝回执 | `commandId`, `bindingEpoch`, `planId`, `planVersion`, `result (APPLIED \| REJECTED)`, `reasonCode` |
| `GUARDIAN_MESSAGE_ACK` | 监护人留言送达/已读回执 | `bindingEpoch`, `guardianMessageId`, `status (DELIVERED \| READ \| PLAYED)`, `actedAt` |
| `SLOT_TELEMETRY` | 每个药仓的药物种类、数量与重量 | `bindingEpoch`, `trigger`, `isFullSnapshot`, `slots[]` |
| `INTAKE_CONFIRMED` | **仅按盒端「确认」键触发**，单次用药完成情况 | `bindingEpoch`, `planId`, `planVersion`, `taskId`, `slot`, `status`, `plannedQuantity`, `actualQuantity`, `unit`, `weightDeltaGrams`, `confirmedAt`, `source="DEVICE_SELF"` |
| `PLAN_PROGRESS_SYNC` | 当前计划各任务完成状态汇总（对账） | `bindingEpoch`, `planId`, `planVersion`, `planStatus`, `tasks[]` |
| `MISSED_DOSE_EVENT` | 漏药事件（窗口截止未按确认） | `bindingEpoch`, `planId`, `planVersion`, `taskId`, `slot`, `medicineKind`, `plannedQuantity`, `unit`, `scheduledAt`, `windowEnd`, `detectedAt`, `remindedCount`, `lidOpenedDuringWindow`, `reason`, `slotRemainingCount`, `slotWeightGrams` |
| `DEVICE_STATUS` | 设备综合状态快照 | `bindingEpoch`, `online`, `operatingState`, `appliedPlanId`, `appliedPlanVersion`, `selectedSlot`, `openSlots`, `soundEnabled`, `batteryPercent`, `charging`, `clockTrusted`, `deviceTime`, `unreadMessageCount`, `activeFaults[]`, `firmwareVersion` |
| `DEVICE_EVENT` | 离散事实轨迹事件 | `bindingEpoch`, `kind`, `planId`, `planVersion`, `taskId`, `slot`, `errorCode` |
| `BATCH_DOUBLE_CHECK` | 同一批次逐项确认后的整体二次核对 | `bindingEpoch`, `planId`, `planVersion`, `batchId`, `confirmedAt`；详细字段待实现前细化 |
| `SLOT_CALIBRATION` | 单仓单粒模拟重量的校准结果 | `bindingEpoch`, `slot`, `medicineKind`, `unitWeightGrams`, `calibratedAt`；详细字段待实现前细化 |

### 4.3 双向保活

- `PING` / `PONG`：`data = { timestamp: string }`（UTC 时间，服务端可在 `PONG` 返回服务端时间协助检测时钟偏移）。

### 4.4 认证控制帧

认证控制帧独立于第 3 节的业务信封，不分配 eventSeq、不参与 SERVER_ACK、不记录 token 或完整内容：

| 方向 | 示例结构 | 说明 |
| --- | --- | --- |
| 设备 → 服务端 | `{ "type": "AUTH", "token": "<JWT>" }` | 连接后首帧；通过后服务端发送 `AUTH_OK`、`SESSION_WELCOME` |
| 服务端 → 设备 | `{ "type": "AUTH_OK", "expiresAt": "<UTC>" }` | 认证或更新凭据成功，给出该连接确认使用的 JWT 到期时间 |
| 设备 → 服务端 | `{ "type": "AUTH_RENEW" }` | 已认证连接在令牌到期前 24 小时内申请续期 |
| 服务端 → 设备 | `{ "type": "AUTH_RENEWED", "token": "<JWT>", "expiresAt": "<UTC>" }` | 仅通过已认证 WSS 返回新令牌；不代表设备已持久化 |
| 设备 → 服务端 | `{ "type": "AUTH_UPDATE", "token": "<JWT>" }` | 设备持久化新令牌后提交；成功后回 `AUTH_OK`，不重复发送 `SESSION_WELCOME` |
| 服务端 → 设备 | `{ "type": "AUTH_ERROR", "code": "<stable-code>" }` | 认证失败时仅返回稳定错误码，随后关闭；不返回 token 或内部异常 |

处理顺序、有效期、限流和失败恢复以 [设备鉴权设计](../device-authentication-design.md)为准。

---

## 5. 关键业务载荷样例

### 5.1 用药计划下发与变更（`PLAN_COMMAND`）

计划版本快照不可变。`planVersion` 以 `(deviceId, bindingEpoch)` 为范围递增：每次新建、修改、暂停、恢复或取消生成下一个版本；同一纪元更换 planId 也不重置，换绑进入新纪元后从 1 开始（`PAUSE` / `CANCEL` 的 `tasks` 为空数组）。首版 `previousVersion` 为 null，此后指向该设备绑定纪元的上一版已发布快照；它用于描述发布历史，不能假定设备已应用该版本。`planId`、`taskId` 和同次用药批次的 `batchId` 使用 UUID；服务端在任务中提供 `batchId`，同批次逐项确认后再提示整体二次核对。批次字段的兼容迁移尚未实现。

```json
{
  "schemaVersion": "1.0",
  "type": "PLAN_COMMAND",
  "messageId": "2d35d83b-8b76-4c36-9f64-7c01c112a001",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T07:55:00Z",
  "connectionId": null,
  "expiresAt": "2026-12-03T08:05:00Z",
  "data": {
    "bindingEpoch": 1,
    "planId": "11111111-1111-4111-8111-111111111111",
    "planVersion": 4,
    "previousVersion": 3,
    "action": "REPLACE",
    "changeType": "UPDATED",
    "changeSummary": "2号仓午间剂量调整为1片",
    "title": "每日慢病用药计划",
    "effectiveAt": "2026-12-03T00:00:00Z",
    "validUntil": "2026-12-10T00:00:00Z",
    "timezone": "Asia/Shanghai",
    "tasks": [
      {
        "batchId": "44444444-4444-4444-8444-444444444444",
        "taskId": "22222222-2222-4222-8222-222222222222",
        "slot": 1,
        "medicineKind": "capsule",
        "scheduledAt": "2026-12-03T00:00:00Z",
        "windowEnd": "2026-12-03T00:30:00Z",
        "quantity": "1",
        "unit": "粒",
        "instructions": "早餐后温水送服"
      },
      {
        "batchId": "55555555-5555-4555-8555-555555555555",
        "taskId": "33333333-3333-4333-8333-333333333333",
        "slot": 2,
        "medicineKind": "tablet",
        "scheduledAt": "2026-12-03T06:30:00Z",
        "windowEnd": "2026-12-03T07:00:00Z",
        "quantity": "1",
        "unit": "片",
        "instructions": "午餐后服用"
      }
    ]
  }
}
```

### 5.2 用药提醒（`REMIND_COMMAND`）

```json
{
  "schemaVersion": "1.0",
  "type": "REMIND_COMMAND",
  "messageId": "9a1c3f10-3321-4f88-a772-50b4d9d9a102",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T06:30:00Z",
  "connectionId": null,
  "expiresAt": "2026-12-03T07:00:00Z",
  "data": {
    "bindingEpoch": 1,
    "planId": "11111111-1111-4111-8111-111111111111",
    "planVersion": 4,
    "taskId": "33333333-3333-4333-8333-333333333333",
    "slot": 2,
    "trigger": "SCHEDULED",
    "scheduledAt": "2026-12-03T06:30:00Z",
    "windowEnd": "2026-12-03T07:00:00Z",
    "repeatIndex": 1,
    "autoOpenLid": true,
    "playSound": true
  }
}
```

### 5.3 监护人留言（`GUARDIAN_MESSAGE`）

```json
{
  "schemaVersion": "1.0",
  "type": "GUARDIAN_MESSAGE",
  "messageId": "c1f88212-1e5a-4d30-8834-21df8a001103",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T06:35:00Z",
  "connectionId": null,
  "data": {
    "bindingEpoch": 1,
    "guardianMessageId": "gm-20261203-01",
    "senderId": "11111111-2222-4333-8444-555555555555",
    "senderName": "女儿 · 林女士",
    "kind": "TEXT",
    "textContent": "妈，中午那顿记得先吃点饭再吃2号仓的药，我晚上六点去看您。",
    "audioUrl": null,
    "audioDurationSec": null,
    "priority": "NORMAL",
    "requireAck": true,
    "relatedTaskId": "33333333-3333-4333-8333-333333333333",
    "createdAt": "2026-12-03T06:35:00Z",
    "displayUntil": "2026-12-03T14:00:00Z"
  }
}
```

### 5.4 药仓数量与重量上报（`SLOT_TELEMETRY`）

```json
{
  "schemaVersion": "1.0",
  "type": "SLOT_TELEMETRY",
  "messageId": "e8d44f00-7d89-410c-9a0b-3244b199a201",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T06:31:10Z",
  "connectionId": "5e0a2398-402c-414b-a1aa-9191c0000001",
  "eventSeq": 13,
  "data": {
    "bindingEpoch": 1,
    "trigger": "SLOT_CHANGED",
    "isFullSnapshot": false,
    "slots": [
      {
        "slot": 2,
        "lidOpen": true,
        "medicineKind": "tablet",
        "pillCount": 1,
        "weightGrams": "0.5",
        "weightUnit": "g",
        "sensorStatus": "OK",
        "updatedAt": "2026-12-03T06:31:10Z"
      }
    ]
  }
}
```

### 5.5 盒端按「确认」键上报服药完成（`INTAKE_CONFIRMED`）

```json
{
  "schemaVersion": "1.0",
  "type": "INTAKE_CONFIRMED",
  "messageId": "7b2219cd-859a-44d3-9d0c-88cc22aa0202",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T06:31:15Z",
  "connectionId": "5e0a2398-402c-414b-a1aa-9191c0000001",
  "eventSeq": 14,
  "data": {
    "bindingEpoch": 1,
    "planId": "11111111-1111-4111-8111-111111111111",
    "planVersion": 4,
    "taskId": "33333333-3333-4333-8333-333333333333",
    "slot": 2,
    "status": "TAKEN",
    "plannedQuantity": "1",
    "actualQuantity": "1",
    "unit": "片",
    "weightDeltaGrams": "-0.5",
    "confirmedAt": "2026-12-03T06:31:15Z",
    "source": "DEVICE_SELF"
  }
}
```

### 5.6 漏药事件（`MISSED_DOSE_EVENT`）

```json
{
  "schemaVersion": "1.0",
  "type": "MISSED_DOSE_EVENT",
  "messageId": "44bc21aa-9183-4210-8119-09ff88110203",
  "deviceId": "demo-box-01",
  "occurredAt": "2026-12-03T07:00:01Z",
  "connectionId": "5e0a2398-402c-414b-a1aa-9191c0000001",
  "eventSeq": 15,
  "data": {
    "bindingEpoch": 1,
    "planId": "11111111-1111-4111-8111-111111111111",
    "planVersion": 4,
    "taskId": "33333333-3333-4333-8333-333333333333",
    "slot": 2,
    "medicineKind": "tablet",
    "plannedQuantity": "1",
    "unit": "片",
    "scheduledAt": "2026-12-03T06:30:00Z",
    "windowEnd": "2026-12-03T07:00:00Z",
    "detectedAt": "2026-12-03T07:00:01Z",
    "remindedCount": 2,
    "lidOpenedDuringWindow": false,
    "reason": "WINDOW_EXPIRED_NO_OPEN",
    "slotRemainingCount": 2,
    "slotWeightGrams": "1.0"
  }
}
```

---

## 6. 核心业务边界与可靠性约束

1. **逐药确认与批次二次核对**：
   - 用户点击确认，记录其对当前药物“已服用”的主动确认；该记录是用户自报，不是客观测量出的吞服证明。开盖、合盖、重量变化本身不生成确认。
   - 每次用药批次由服务端任务中的 `batchId` 标识；该批次所有药物逐项确认后，提示用户 double-check。每个药物的确认与整个批次的二次核对是两个状态；仅逐项确认不能替代最后一步。
   - 若按计划应减少 2 粒但校准后的重量变化仅对应 1 粒，展示差异并由用户决定实际情况，再提交用户选择及差异依据；不得自动把少取、超取或无变化一律改成“已服用计划量”，也不改写原计划。差异处理选项和变更权限须在界面设计中明确。
2. **初始化与单粒重量校准**：
   - 装药初始化时，每仓先放一粒该药并测量单粒模拟克重；记录仓号、药品、单粒重量、单位、校准时刻与来源。空仓去皮、重量稳定判断和传感异常须有明确反馈；换药或测量异常后重新校准。
   - 按计划数量与校准重量估计预期变化，与实际重量差共同辅助用户核对；重量变化不是单独的服药确认。数据记录及库存调整须保留原始测量、用户选择和更正历史。
3. **未确认及异常**：
   - 虚拟设备在线且时钟可信时，窗口截止未确认可上报异常；设备离线、时钟不可信或数据待同步时单列“待核实”，不直接认定实际漏服。迟到确认保留原事实及更正依据。
4. **可靠补传与幂等**：
   - 除纯心跳 `PING` / `PONG` 和 `SERVER_ACK` 外，设备业务上行（包括 `PLAN_ACK`、`GUARDIAN_MESSAGE_ACK`、`SLOT_TELEMETRY`、`DEVICE_STATUS`、`PLAN_PROGRESS_SYNC`、确认、异常、校准和批次核对）均须可靠持久化、稳定 `messageId` 和按序补传；只有收到服务端针对该消息的 `SERVER_ACK`（`ACCEPTED` / `DUPLICATE`）才可出队。`SERVER_ACK` 和心跳不再互相确认，避免无限回执。
   - 数据库按 `(device_id, message_id)` 处理消息级去重并验证重复内容一致；库存领用和任务确认另按稳定任务业务键幂等，设备重复补传不可重复扣库存或改变既有结果。`REJECTED` 保留失败状态与原因，由用户/服务端处理，不伪装成功或无限自动重发。
   - 计划只有设备完成校验、持久化和切换后才能返回 `PLAN_ACK: APPLIED`；服务端收到并成功处理该回执后标为设备已应用。设备还须等待服务端对 `PLAN_ACK` 的 `SERVER_ACK` 才能清除该回执。WebSocket 发送成功不表示计划已应用或业务入账。
   - 相同 commandId、相同内容的重传返回原处理结果，不重复应用；同一 ID 不同内容拒绝。同一纪元同版本的重连对账若快照内容相同，可无副作用地回 APPLIED；内容冲突则拒绝，低于持久化版本高水位的命令拒绝。取消后也要保留高水位。
5. **语音留言**：
   - 语音留言服务端保存并关联发送者、目标用药人及设备绑定；浏览器缓存一份用于播放/离线体验。联网访问或重放前核对当前对象及监护授权，撤权后的缓存不能作为有效授权；离线时无法即时感知远端撤权，必须设定缓存访问有效期与到期处理。缓存淘汰、服务端文件存储/保留期和请求接口待实现前细化。

## 7. 待决事项与实现状态

- 断线补传同时记录事件产生时的原连接 ID 和服务端真实接收时的连接 ID；设备离线产生事件的原连接 ID 为 null。每设备每绑定纪元的 eventSeq 独立递增；同事件重放保留 messageId、原连接、原发生时间、bindingEpoch 和 eventSeq。序号及消息入队须在同一 IndexedDB 事务中持久化；序号丢失或存储异常时暂停可靠上报并进入对账，不能在同一纪元静默归零。全量/增量状态顺序及异常恢复细节仍需落实。
- `planVersion` 按设备和绑定纪元递增已定案；需实现并发版本分配、设备持久化水位与幂等回执。批次字段、校准和批次二次确认消息尚未与前后端实现联调。
- JWT 的首帧认证、连接内续期、授权会话撤销和过期重配对方案已设计，尚未落地；不得仅凭 JWT 三天有效期假定可撤销。
- 当前代码仍有本地原型、同步存储和先发计划回执等待修复；本协议变更是目标，不代表功能已经实现、数据已入账或实际运行通过。
