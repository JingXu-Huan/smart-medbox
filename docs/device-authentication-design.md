# 虚拟设备 JWT 鉴权与续期设计

状态：设备 JWT 鉴权与续期设计已定稿，V7 数据库迁移源码已新增；**迁移未执行，服务端、客户端和业务流程尚未实现或联调**。适用 WebSocket v1、DEV-R08、CONST-04/05/07/08/10。用户登录会话仍使用既有 Bearer 会话，与设备 JWT 完全分离。

## 设备令牌与绑定

- 设备 JWT 签发后有效 72 小时，JWT 头显式 `typ=device+jwt`，包含 `iss`、`aud=medbox-device`、`sub=deviceId`、`bindingEpoch`、设备授权会话 `sid`、令牌 `jti`、`iat` 和 `exp`；不放患者姓名、药品、健康数据或其他敏感信息。
- 首版签名固定使用 HS256，密钥由服务端生成的至少 256 位随机秘密配置，禁止默认密钥；按 `kid` 选择受信密钥，严格限制允许算法、验证签名、类型、签发者、受众、时间和设备身份。不同用途的令牌采用互斥校验规则。
- 服务端保存设备授权会话的 `sid`、设备 ID、绑定纪元、创建/撤销时间和操作者，必要时保存令牌标识摘要；不存或记录 JWT 原文。会话有效性由是否撤销及当前绑定共同决定，不以数据库会话记录替代 JWT 自身三天到期检查。验证 JWT 后还须检查该会话未撤销、设备状态及当前绑定纪元一致。单靠 JWT 自身无法保证撤销即时生效。
- 首次开通或过期后，由已认证且有该设备绑定权限的用户在管理端生成单次配对码，输入到独立虚拟设备端。配对码为安全随机、至少 128 位熵，5 分钟有效；仅以 HTTPS（本地仅 loopback HTTP）发送到设备凭据交换接口，服务端只保存摘要，并在事务内验证权限、设备及绑定、一次性消费后签发设备 JWT。可展示为复制码或二维码，不预置共享密码；重试已消费配对码失败。接口须限流、不得缓存或记录配对码。签发成功但响应丢失时不允许复用已消费配对码；由授权用户重新生成配对码，新的成功配对撤销旧设备会话。配对流程尚未实现。
- 同一虚拟设备授权会话内 JWT 保存在该设备端同源 IndexedDB，供页面刷新后恢复，续期写入使用事务且不得让较旧的响应覆盖较新的令牌；JWT 不放入 URL、前端源码、模型上下文或运行/请求/消息日志。IndexedDB 中的令牌可被同源脚本读取，需限制脚本来源、避免注入并保护设备浏览器；不能把本地存储视为硬件密钥库。用户清除站点数据后需重新配对。

## 配对 API 契约（设计，尚未实现）

- `POST /api/v1/device-auth/pairings`：管理端以用户 `Authorization: Bearer` 会话请求，body 为 `{ "deviceId": "..." }`。服务端校验 `device.bind` 角色权限、用户对当前用药人的本人/有效监护授权、设备当前绑定及状态；成功只返回一次随机配对码和 `expiresAt`。响应禁止缓存。配对码不是用户会话、JWT 或设备 ID。
- `POST /api/v1/device-auth/exchange`：虚拟设备以 `{ "deviceId": "...", "pairingCode": "..." }` 兑换，不需要用户登录会话。服务端按摘要查找、锁定码和设备绑定行，检查未消费、未撤销、未过期、设备和纪元一致，并重新核查签发人当前账号、功能权限和对目标用药人的授权；在同一事务内消费配对码、撤销先前设备会话并建立新设备会话，成功仅返回一次 `{ "deviceId", "bindingEpoch", "accessToken", "expiresAt" }`；不返回或记录摘要。响应 `Cache-Control: no-store`，并关闭不必要的跨域访问。
- 参数检查、无效/过期/已用码、未授权设备或不匹配均返回稳定错误码且不得泄漏凭据；限流以 IP 与设备为维度。配对码和 JWT 不出现在 URL、日志或可持久化的业务消息中。换绑与兑换使用一致的设备/绑定锁顺序，防止旧纪元码成功。

## 建连与首帧认证

1. 浏览器通过 `wss://host/ws/device/{deviceId}` 发起连接，URL、子协议和查询参数不携带 JWT；仅本地 loopback 可使用 `ws://`。浏览器原生 WebSocket 接口不能自行设置 Authorization 请求头。
2. 服务端校验 Origin 白名单、限制未认证连接数量和帧大小，建立有限期的**未认证连接**；此时不发送 `SESSION_WELCOME` 或任何业务数据，不接收业务消息。
3. 客户端在连接建立后发送唯一允许的认证首帧 `{"type":"AUTH","token":"<device JWT>"}`。该帧不走业务收发日志和可靠消息队列；从建立连接起 5 秒内未认证成功则关闭。认证失败统一返回不含凭据的错误并关闭。
4. 服务端校验签名与所有强制声明、token 的 `sub` 是否等于路径 `deviceId`，再核查会话、设备及绑定纪元；通过后建立可信设备上下文，并在服务端生成唯一 `connectionId`。先发 `AUTH_OK`（仅含凭据到期时间，不能回显 token），再发 `SESSION_WELCOME`，随后才允许业务消息与补传。
5. 同设备仅保留一个已认证活动连接：新连接完成认证后替换旧连接；服务端使用自身连接身份区分新旧状态，旧连接不能覆盖新连接。设备业务消息逐条校验当前会话与绑定权限。

`AUTH`、`AUTH_OK`、`AUTH_RENEW`、`AUTH_RENEWED`、`AUTH_UPDATE` 和 `AUTH_ERROR` 是连接控制帧，不适用业务 `eventSeq` / `SERVER_ACK`，不触发 ACK 循环。WebSocket 建连成功不等于认证成功。现有前端把 token 放入 URL 的原型须替换，服务端在上述认证机制完成前保持默认拒绝。

## 三天续期与异常

- 客户端依据已验证的 token 过期时间，在距离到期 24 小时内且已认证、在线时，通过当前已认证的 WSS 连接发送 `AUTH_RENEW`。服务端重新检查当前 JWT 未过期、sid 未撤销、设备与绑定仍有效，然后签发新的 72 小时 JWT；通过 `AUTH_RENEWED` 返回，认证控制帧不得进入日志或业务消息队列。
- 设备先把新 JWT 持久化成功，再发送 `AUTH_UPDATE` 首次携带新 token 到当前连接；服务端重新完整校验通过后更新该连接的认证到期时间并回 `AUTH_OK`。直到更新成功，原连接仍按旧 JWT 的到期时间关闭；收到无效更新则拒绝并关闭。保存失败则保留旧令牌并提示/重试。`AUTH_UPDATE` 重复投递在同一连接内按新 token 验证后幂等更新，认证控制帧不入业务队列或日志。
- 新 token 发出后，旧 JWT 仍仅在其原到期时间内有效，避免回复丢失或浏览器崩溃使设备立即失联。它们共用同一 `sid`，撤销该会话可同时令两者失效；不是永久有效的旧凭据。
- 如果回复丢失、网络中断或进程重启，在旧令牌仍有效且设备授权未撤销时，可重连认证并再次发起续期；定时器受休眠影响时，恢复后立即检查剩余时间。`AUTH_RENEW` / `AUTH_RENEWED` 是认证控制帧，不进入可靠业务队列，失败重试不得产生业务副作用。
- 服务端在 `AUTH_OK` / `AUTH_UPDATE` 成功时更新连接到期计时，并按当前已确认令牌的到期时间关闭未续期连接；过期后不能用已过期 JWT 续期，应重新通过授权用户的配对流程开通。离线不声称能实时撤销设备本地缓存，离线本地行为仍受计划有效期、时钟与现有规则限制。
- 换绑、解绑、禁用或主动撤销时，在同一事务使对应 sid 无效并维护绑定变更；事务提交后立即关闭该设备旧连接。若进程宕机导致关闭动作未执行，连接重建、每条消息和续期时都要重新查当前授权状态；不得依赖仅校验 JWT 签名。被撤销的旧凭据不得重连或续期。
- 未收到续期响应、状态存储失败、认证后重复的首帧 AUTH（不含幂等重试的 AUTH_UPDATE）、鉴权超时、签名/受众/设备/纪元不匹配及服务器不可用都不能进入业务就绪状态。错误不返回令牌或堆栈；客户端保留未获业务 ACK 的队列，不伪装同步成功。

## 与数据库及用户会话的边界

现有 V3 `auth_session` 是用户登录会话，不能拿来冒充设备身份；V5 `device_binding` 是绑定历史，不足以撤销设备 JWT。V7 迁移源码增加设备授权会话及单次配对码摘要，记录设备、绑定纪元、时效、撤销和操作者；使用逻辑关联，应用服务处理存在性与并发一致性。每设备最多一个未撤销授权会话，新配对须先在事务内撤销旧会话；每枚配对码至多消费一次。V7 不回填或自动发放令牌。迁移未执行，接口与业务实现尚未完成。

## 依据

- [RFC 8725：JWT 最佳实践](https://www.rfc-editor.org/rfc/rfc8725.html)：固定算法、验证签名、签发者与受众、区分不同令牌用途。
- [MDN：WebSocket 构造器](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/WebSocket)：浏览器原生构造器只接收 URL 和可选子协议，无法传递自定义 Authorization 请求头。

## 新流程同步（V8 盒端扫码配对 + `ws-ticket` 子协议握手，依据 `handoff-pairing-backend.md`）

按已敲定的 [后端交接文档](handoff-pairing-backend.md)，后端已新增源码与单元测试（真实 PostgreSQL 迁移与局域网双浏览器联调待执行）：

- **盒端扫码配对与可恢复领票**：保留 V7 `device_auth_session`（`sid`）并新增 V8 `device_pairing_session`；由盒端经 `POST /api/v1/device-pairing/sessions` 创建 180 秒配对会话（返回 `qrPayload`、`shortCode`、`fingerprint` 及仅盒端持有的 `claimToken`），管理端登录后携 Bearer 调 `POST /api/v1/device-bindings/preview` 与带 `Idempotency-Key` 的 `POST /api/v1/device-bindings/confirm` 完成原子绑定/换绑（同设备同患者恢复凭据不递增 `bindingEpoch`），盒端在 `claim_expires_at` 有限窗口内凭 `X-Pairing-Claim` 调 `POST /api/v1/device-pairing/sessions/{id}/claim` 领取 72 小时 HS256 `device+jwt`（支持丢包串行重试且保持每设备至多 1 条活跃 `device_auth_session`）。
- **短期一次性 `ws-ticket` 握手与 HTTP 续期**：设备携 `Bearer <deviceJwt>` 调用 `POST /api/v1/device/ws-ticket` 换取 30 秒一次性票据（仅库内存储 SHA-256 摘要，V8 `device_ws_ticket`），连接 `/ws/device/{deviceId}` 时经 `Sec-WebSocket-Protocol` 传入 `medbox.v1, medbox.ticket.<ticket>`（禁止放入 URL 查询参数），服务端单次原子消费并复核 `device_auth_session` 与当前绑定后下发 `SESSION_WELCOME`。续期经 `POST /api/v1/device/token/refresh` 签发同 `sid` 的新 72 小时 JWT（旧 JWT 在原有效期内仍可用以容忍响应丢失，撤销 `sid` 则同时失效）。
- **配置与解绑**：HS256 签名密钥由 `MEDBOX_DEVICE_JWT_SECRET`（至少 32 字节）注入，禁止默认密钥，未配置时默认拒绝；`POST /api/v1/device-bindings/{deviceId}/unbind` 或换绑在事务内撤销 `device_auth_session` 并在提交后强制关闭现存设备 WebSocket 连接。
