# 后端交接：局域网设备配对与绑定

状态：前后端实现交接，尚未完成数据库迁移和端到端验证。配对、身份上下文、设备端对接，以及下列当前绑定查询、确认结果查询和安全取消接口均已有源码，仍需真实数据库与跨浏览器联调验证。管理端和虚拟设备可运行在不同浏览器或电脑，所有配对状态、授权、绑定和凭据必须通过同一服务端，不使用 BroadcastChannel 作为跨端通信。适用 CONST-01/04/05/06/07/08/10。

## 已确认的用户流程

1. 虚拟设备现场操作进入配对，服务端创建 180 秒会话并返回二维码内容、人工核对特征码、短口令及仅设备持有的 `claimToken`。已绑定设备再次配对须先在设备端确认。
2. 管理端必须先使用账号密码登录，获取服务端返回的账号、有效角色、权限和可选用药人，选定本人或 ACTIVE 监护对象，具备 `device.bind` 后才可进入配对。登录与 `/me` 返回格式以 `backend/src/main/java/io/github/jingxuhuan/medbox/identity/design.md` 的 IDN-R16/17 为准；源码已有扩展，仍待实际联调。
3. 管理端识别二维码或输入短口令，携用户 Bearer 和 patientId 预检；展示设备 ID、型号、特征码、目标用药人以及换绑/替换警示。用户核对并明确确认后，服务端再次检查权限与对象授权，在事务内绑定；换绑需要显式确认。不能把预检或前端按钮隐藏当作鉴权。
4. 设备用自己的 `claimToken` 查询状态及领取设备 JWT，管理端用户 Bearer 不传给设备。绑定成功与设备在线是两个状态。设备 JWT 有效期 72 小时；按新设计以短期一次性 wsTicket 建立 WebSocket，详细续期与断线处理需同步协议。

## 目标接口与前端对接约定

均通过同一后端提供；生产使用 HTTPS/WSS，局域网 HTTP 仅限可信测试环境，不用于生产。接口失败返回稳定错误代码，不将原始令牌输出到日志，敏感响应 `Cache-Control: no-store`。以下 JSON 字段为对接约定，如需调整请先同步管理端与设备端。

| 接口 | 调用方和用途 |
| --- | --- |
| `POST /api/v1/device-pairing/sessions` | 设备创建会话；返回 `pairingId`、`deviceId`、`fingerprint`、`qrPayload`、`shortCode`、`claimToken`、`expiresAt`。 |
| `GET /api/v1/device-pairing/sessions/{id}/status` | 设备以 `X-Pairing-Claim` 查询会话状态，不返回用户隐私。 |
| `POST /api/v1/device-pairing/sessions/{id}/cancel` | 设备以 `X-Pairing-Claim` 取消尚可取消的会话。 |
| `POST /api/v1/device-pairing/sessions/{id}/claim` | 设备以 `X-Pairing-Claim` 领取设备 JWT；须校验会话和绑定。 |
| `POST /api/v1/device-bindings/preview` | 管理端 Bearer；请求 `{patientId, pairingInput}`，其中 `pairingInput` 是扫码取得的完整 URI 或手输短口令。返回 `{deviceId, deviceModel, fingerprint, patientId, conflictType}`；`conflictType` 为 `NONE`、`PATIENT_HAS_DEVICE`、`DEVICE_BOUND_OTHER`、`BOTH`。不得泄露原用药人身份。 |
| `POST /api/v1/device-bindings/confirm` | 管理端 Bearer 和 `Idempotency-Key`；请求 `{patientId, pairingInput, confirmRebind}`，返回 `{bindingId, deviceId, bindingEpoch, boundAt}`。每次提交重新校验权限、对象、配对码和冲突。网络重试同一键返回原结果且不得重复增加纪元。 |
| `GET /api/v1/device-bindings/current?patientId={patientId}` | 管理端 Bearer；逐次校验 `device.read` 和当前患者对象授权。返回 `{binding: null}` 或 `{binding: {bindingId, deviceId, bindingEpoch, boundAt, connectionStatus}}`；`connectionStatus` 为 `ONLINE`、`OFFLINE` 或 `UNKNOWN`，无可信连接状态时为 UNKNOWN，不能猜测。无绑定用 null，401/403/不可用不能伪装为无绑定。 |
| `GET /api/v1/device-bindings/confirmations/{idempotencyKey}?patientId={patientId}` | 管理端 Bearer；按当前 actor、`device.bind`、patientId 当前对象授权查询该 actor 的确认请求。返回 `{status:"SUCCEEDED", binding:{bindingId,deviceId,bindingEpoch,boundAt}}`、`{status:"REJECTED"}`、`{status:"CANCELLED"}`、`{status:"PENDING"}` 或 `{status:"UNKNOWN"}`；无记录只能返回 UNKNOWN，不能断言失败。成功结果需要与确认事务原子持久化，查询不得泄漏其他操作者或其他患者数据。 |
| `POST /api/v1/device-bindings/confirmations/{idempotencyKey}/cancel` | 管理端 Bearer，请求 `{patientId}`，授权同确认结果查询。与原确认按 actor+键串行化并设置防重栅栏：已提交返回 SUCCEEDED 和原结果；仍在执行返回 PENDING；确定未来不能提交时持久化并返回 CANCELLED；不得因尚未收到请求就直接宣称取消却允许迟到请求提交。重复调用幂等，权限撤销或服务不可用时不伪装成功。 |
| `POST /api/v1/device-bindings/{deviceId}/unbind` | 管理端 Bearer，校验 `device.bind` 和对象授权，解除绑定、撤销会话、断开旧连接。 |
| `POST /api/v1/device/ws-ticket` | 设备 Bearer JWT 换取 30 秒一次性握手票据；票据通过 WebSocket 子协议携带，不进入 URL。 |
| `POST /api/v1/device/token/refresh` | 设备 Bearer JWT 续期；需明确客户端持久化及响应丢失恢复。 |

登录用户无权限、无对象关系或会话失效时应拒绝；`401` 表示会话失效，`403` 表示授权不足，过期或已取消的配对内容使用可区分的错误，冲突或需重新确认时使用 `409`。错误需保留稳定 code，不能泄露其他患者信息。管理端会以登录上下文展示授权范围，但以后端每次请求的判定为准。

## 数据库与事务

- 保留既有 V7 `device_auth_session` 和 `device_pairing_code` 迁移；后续 V8 增加新流程 `device_pairing_session`，旧 `device_pairing_code` 不用于新流程，避免重复引入 `device_credential`。数据库均无执行证明，禁止假设已执行；禁止创建第二个 V7 或改写已应用迁移。
- 会话应保存设备身份、配对挑战/短口令及领取令牌摘要、状态、过期时间和确认后的患者、操作者、绑定及纪元等；明文令牌不持久化到服务端日志或业务表。随机令牌须使用安全随机数。配对与领取令牌独立，后者不进入二维码。
- 确认事务复核会话、权限、患者、当前绑定与预检冲突；按统一顺序锁定受影响对象，历史不一致时拒绝。换绑保留历史归属、关闭旧绑定、撤销旧设备授权、递增设备绑定纪元、写入新绑定。提交后断开旧连接；历史事实不转移。
- 每个设备和绑定纪元的计划版本、事件序号各自递增；真正换绑才进入新纪元。设备和同一患者恢复凭据时不重复换绑或递增纪元。
- 绑定确认后进入有限时等待领取状态；原设备持 `claimToken` 时允许在期限内串行重试并保持至多一个有效设备授权会话；令牌丢失或过期则重新开码，由有权用户再次确认。要覆盖领取响应丢失、重复确认与并发撤销，说明并实现可恢复的事务边界，不能仅标记 CLAIMED 后让设备永久失去凭据。
- 管理端确认结果查询与取消的幂等记录属于业务去重状态，不是操作日志；绑定与成功结果同事务提交。确认、查询和取消须一致地校验当前操作者、权限与目标患者授权，并对相同键不同请求拒绝。REJECTED 只用于最终拒绝、保证同键请求不会提交的状态；缺少记录或仍不确定时为 UNKNOWN。取消的防重栅栏须覆盖迟到的原请求，记录保留期须覆盖客户端恢复窗口；实现细节和失败状态由后端 SDD 明确。
- 已补 V8 历史确认记录的 V9 查询与取消兼容及当前绑定指针一致性保护，见设备模块 DEV-R10/DEV-AC10；源码和测试尚未执行。升级到 V9 时必须停止旧版确认写入或协调实例统一升级，因为旧版不受 V9 取消栅栏约束。

## 明确边界与未完成事项

- 用户决定暂缓匿名开码时的可信设备身份认证，以及换绑并发和短口令的进一步安全设计；这是已知限制，不能宣称能防止设备冒充。已有唯一性、事务和基本限流不可省略或宣称已验证。
- 局域网普通 HTTP 中浏览器摄像头通常不可用；必须允许用户在管理端手动粘贴二维码内容或输入短口令完成测试。服务端需能从局域网访问，CORS、监听地址和代理只按实际部署开放；不得把明文局域网测试当正式安全配置。
- 虚拟设备前端已有创建、轮询、取消和领取接口的接入源码；实际数据库、服务端及不同浏览器间的配对与连接仍需联调。设备端不得把 `claimToken` 或 JWT 广播到其他页面或日志。
- 此交接以已确认的新方案为准；`docs/device-authentication-design.md` 保留的旧配对及首帧认证已明确标记为历史，`docs/protocol/websocket-v1.md` 的当前握手以一次性票据为准。来源设计：`C:/Users/24053/.gemini/antigravity/brain/381455eb-048a-418c-9e43-c17c0387e435/device_qr_binding_design.md`；其中旧 V7、`device_credential`、一次领取即无法恢复等与本交接冲突处，以本交接及用户后续决定为准。
- 最低验收目标：两台局域网浏览器完成登录选人、开码、预检、确认、设备领取和上线；验证无权限、过期、取消、换绑、重复确认和领取失败恢复。记录真实执行结果，不以源码或迁移存在代替验证。
