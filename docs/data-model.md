# 数据模型

PostgreSQL 是业务事实来源。V1 建立基础表，V2 移除物理外键，V3 补齐账号与登录基础结构，V4 移除历史空日志表；V5 增加角色权限及设备绑定历史，V6 调整 WebSocket 发件箱结构，V7 增加设备授权会话和配对码摘要；相关迁移源码尚未执行。账号密码登录及会话已有源码，尚未验证；注册、监护同意、RBAC 鉴权、计划发布和业务入账仍待实现。

## 关联与演进

遵守 CONST-04、CONST-06、CONST-07、CONST-10 / ADR-008、ADR-009、ADR-010。所有关联均为 ID 逻辑关联，不创建物理外键或级联删除。V1 至 V3 保留原文与校验和，新增结构通过后续 Flyway 迁移演进。

应用服务经对象所属模块 external 校验关联存在性、归属、权限和状态；同库事务通过契约协调。账号归档保留 ID，业务历史不随账号资料或当前绑定删除。关联校验、并发控制和对账不能仅靠一次事前查询；主键、唯一性、非空、字段 CHECK 与索引继续使用。

## 已有迁移定义的表

| 模块 | 表 | 用途与边界 |
| --- | --- | --- |
| identity | app_user | 稳定业务身份和账号资料；无登录凭据的用药人也可由监护人代办 |
| identity | user_login_identifier | 用户名、邮箱、手机号及其验证状态；规范化标识按类型全局唯一 |
| identity | user_password_credential | 每账号至多一份密码编码、失败计数与临时锁定时间 |
| identity | auth_session | 随机会话令牌摘要、过期、撤销及账号认证版本快照 |
| identity | guardianship | patientId、guardianId、PENDING/ACTIVE/REVOKED；禁止自我代办，同一组合最多一条 ACTIVE |
| identity | app_role、app_permission、role_permission、user_role_assignment | V5 功能角色、权限目录、映射与分配历史；不自动授权账号 |
| device | device_binding | V5 的设备/用药人绑定历史及当前绑定唯一约束 |
| device | device_auth_session | V7 可撤销的设备授权会话；与用户登录会话分离 |
| device | device_pairing_code | V7 历史单向配对码摘要（保留迁移，不用于新扫码流程） |
| device | device_pairing_session | V8 盒端发起的 180 秒动态二维码配对会话、确认幂等键与有限时可重试领票状态 |
| device | device_ws_ticket | V8 基于设备 JWT 换取的 30 秒一次性 WebSocket 握手票据摘要 |
| device | device_binding_confirmation | V9 管理端绑定确认的持久化业务幂等去重状态与取消防重栅栏（非审计日志表） |
| device | device | 稳定设备 ID、当前绑定对象、bindingEpoch、已应用版本 |
| device | message_outbox | 设备消息待投递队列；发布计划时与版本同事务入队 |
| prescription | plan_version | 每设备/纪元/版本唯一，含 IANA 时区、有效区间和 JSON 快照；应用保证已发布快照不可变 |
| event | message_inbox | deviceId + messageId 唯一，保留原事件、发生/接收/处理时间 |

### 账号逻辑关系

下图表示逻辑关系与基数，不生成数据库外键。

```mermaid
erDiagram
    app_user ||--o{ user_login_identifier : owns
    app_user ||--o| user_password_credential : has
    app_user ||--o{ auth_session : opens
    app_user ||--o{ guardianship : patient
    app_user ||--o{ guardianship : guardian
```

### app_user：资料与账号状态

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| id | uuid PK | 稳定业务身份，不因登录方式变化而重建 |
| display_name | varchar(80) | 展示名，不能作为唯一登录名 |
| status | varchar(16) | ACTIVE / DISABLED / ARCHIVED；ACTIVE 本身不意味着已经具备登录资格 |
| auth_version | bigint | 正整数，初始 1；改密、禁用、归档等使旧会话失效时递增 |
| created_at / updated_at | timestamptz | 创建/资料更新时间；应用负责更新 updated_at，没有自动更新触发器 |
| last_login_at | timestamptz nullable | 最近一次成功登录；不是失败尝试时间 |
| archived_at | timestamptz nullable | 仅 ARCHIVED 时必须存在，且不早于创建时间 |

不添加互斥的 PATIENT/GUARDIAN 角色列。同一用户可以管理本人，也可以在有效授权下管理另一位用药人。角色是功能授权的独立维度，不是患者或监护身份；不能通过客户端角色直接授予对象访问权。

### user_login_identifier：可扩展登录标识

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| id / user_id | uuid | 标识行 ID / 所属 app_user ID |
| kind | varchar(16) | USERNAME / EMAIL / PHONE |
| normalized_value | varchar(320) | 应用规范化后的查找值；不使用 display_name 查找账号 |
| verified_at | timestamptz nullable | 邮箱/手机号未验证时为 null；用户名不依赖渠道验证 |
| created_at / updated_at | timestamptz | 创建及变更时间 |

- UNIQUE(kind, normalized_value) 防止相同渠道标识被多个账号占用；UNIQUE(user_id, kind) 限制每账号每种标识一条。
- 用户名使用 3–64 位小写 ASCII 字母、数字、点、下划线、连字符，首位为字母或数字。输入去首尾空白并转小写，数据库只接受规范化结果。
- 邮箱采用去首尾空白并转小写的产品查找规则；数据库检查规范化与长度，具体邮箱格式和验证归应用处理。手机号保存带国家码的 `+` 与 2–15 位数字，首位非 0；不猜测国家码。
- 更换 EMAIL/PHONE 时必须清空 verified_at，经新渠道验证后再置值。未验证标识可保存，不能用于登录或找回；V3 没有实现验证流程。
- 首个用例采用用户名加密码；邮箱/手机号入口须连同验证流程实现后才开放。账号归档不释放标识，避免历史身份被新账号接管；其他复用策略需另行决策。

### user_password_credential：密码与临时锁定

user_id 为主键；password_hash 只接受 `{id}encodedPassword` 形式且拒绝 noop，保留算法迁移空间。数据库仅检查编码外形，实际强度、算法白名单和匹配必须由密码编码器负责，不能把前缀检查当作密码验证。

保存 failed_login_attempts、locked_until、password_changed_at、created_at、updated_at。失败计数非负；临时锁定独立于账号 DISABLED 状态。ADR-011 的首个策略固定连续 5 次失败锁定 15 分钟，成功清零，锁定到期后的失败重新计数；入口 IP/全局限流留待网关部署。不在数据库默认生成密码或设置固定口令。

### auth_session：会话失效依据

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| id / user_id | uuid | 会话 ID / 账号 ID |
| token_digest | varchar(64) UNIQUE | 高熵随机令牌的 SHA-256 十六进制摘要；原始令牌不入库或日志 |
| auth_version | bigint | 签发时 app_user.auth_version 快照，不允许默认值掩盖漏传 |
| created_at / last_seen_at | timestamptz | 签发与最近使用时间；后者不延长绝对有效期 |
| expires_at | timestamptz | 绝对过期时间，必须晚于 created_at |
| revoked_at / revocation_reason | nullable | 撤销时间与非空原因必须同时出现；撤销时间不早于创建时间 |

认证必须同时满足账号 ACTIVE、会话未撤销、未过期及 auth_version 相同。退出撤销单会话；改密、禁用、归档在锁定用户行的事务中递增 auth_version，登录签发也锁定该行并重新检查状态/凭据。密码校验可在事务外执行，但签发事务必须复核其对应的凭据版本未变化。会话失效机制不替代逐次监护授权检查。

user_id + expires_at 的未撤销索引用于管理用户会话，expires_at 索引用于清理过期会话；部分索引不使用 now()。ADR-011 已新增随机令牌签发、摘要验证/撤销与独立 STATELESS Bearer 安全链源码，不使用 cookie；账号失败锁定已有源码，入口限流与过期清理仍待实现。其他业务继续默认拒绝，本轮未执行验证。

### V3 升级兼容性

已有 app_user 保留 ID、展示名、created_at；status 回填 ACTIVE、auth_version 回填 1、updated_at 回填原 created_at，last_login_at/archived_at 保持空。三个新表初始为空，不推导用户名、不补造邮箱/手机号、不生成默认密码或会话。需要开通登录的资料账号经后续注册/绑定用例建立凭据。

### 日志边界与 V4

运行、请求、认证、操作审计和 Agent 执行日志均通过 SLF4J/Logback 写入独立目录的 JSON 文件，按日期/大小轮转并限制保留期与归档总量，控制台保留副本。不建日志表，不使用 JDBC appender，也不将日志塞入 inbox/outbox。当前已配置目录、格式与轮转，业务操作日志及外部采集链路尚未实现。

业务数据本身保存 actorId、patientId、source、发生/接收时间和更正引用。计划版本、取药确认、库存台账、消息幂等/投递状态用于业务查询和一致性，继续按业务模型持久化；操作日志不承担这些职责。成功日志在业务提交后输出，拒绝/失败单独记录结果；日志故障不回滚业务，也不承诺数据库与外部日志原子提交。

V4 在事务内锁定旧 audit_log，空表才移除，相关 V3 日志索引随表一并移除。如果存在历史记录则明确报错并保留原表/记录，部署者须先导出核验，再明确清理旧表数据并重试迁移；不能在迁移中自动丢弃历史日志。V1 至 V3 不改写，新库依次迁移到 V4 后不再包含日志表。

## 后续业务模型设计

下表是后续建模基线，**尚未创建对应表或业务实现**。在所属模块同步需求/验收与设计，确定待决业务语义后再新增迁移，避免把未定案流程固化为字段。

| 模块 / 实体 | 核心字段与逻辑关系 | 约束与待决事项 |
| --- | --- | --- |
| identity / 监护同意记录 | guardianshipId、requestedBy、consentedBy、同意证据引用、请求/同意/撤销时间、版本 | 同意机制先定案；业务记录保留操作者/来源，操作日志在提交后输出；撤销与鉴权需有并发边界 |
| identity / 一次性验证凭证 | userId、登录标识引用、凭证摘要、用途、到期/消费时间 | 用于验证/找回的有效性与防重放，属于业务安全状态；渠道与流程定案后建表。认证失败日志写入独立日志目录，不建认证事件日志表 |
| device / device_credential | deviceId、bindingEpoch、凭据摘要、签发/到期/撤销时间 | 不复用用户登录会话；旧纪元凭据不能获得当前权限，历史凭据不决定迟到事件的业务归属 |
| device / device_connection、plan_delivery | deviceId、connectionId、observedAt、在线快照；commandId、versionId、投递/回执/应用状态 | 保存连接观测与 APPLIED 证据；PUBACK 与设备应用分开；重连对账与凭据协议实现前定案 |
| prescription / prescription | patientId、createdBy、来源类型、受控原文引用、录入时间 | 原文与候选、人工核对结果分开；不把原文全文放入日志 |
| prescription / medication_plan、plan_review | 稳定 planId、patientId、deviceId、bindingEpoch、来源处方 ID；reviewerId、reviewedAt、核对内容 | planId 是逻辑计划身份，plan_version.id 是版本行 ID；人工核对凭据必须可追溯，不能靠 AI 自报批准 |
| prescription / plan_version 扩展 | planId、reviewId、action、publishedAt、createdBy，加现有快照与时区 | 版本快照不可变，PAUSE 形成新版本；旧 JSON 回填方式与暂停/恢复状态机先定案，不从未知快照猜测身份 |
| prescription / plan_task | versionId、稳定 taskId、slot、scheduledAt、windowEnd、quantity、unit、药品/库存引用 | 唯一版本内 taskId，仓号 1–6，数量为正 numeric；任务时间在版本有效区间内；taskId 的跨版本继承规则需明确 |
| event / intake_confirmation | task/version/device/binding/patient 引用、actorId、source、quantity、unit、occurredAt、receivedAt、幂等键 | DEVICE_SELF 与 GUARDIAN_PROXY 来源分开；消息去重外，还按任务控制唯一有效业务确认；开盖不产生确认 |
| event / confirmation_revision | 原确认 ID、前次修订 ID、revision、操作者、理由、新值、occurredAt/receivedAt | 只追加更正，保留原事实；并发修订需版本检查，当前有效结果作为投影 |
| event / task_result、alert | task/version/patient 引用、结果类别、证据引用、计算版本；异常类型、处理状态、解决时间 | 离线/故障/待同步单列；迟到事实可重算；统计口径和告警去重键随事件用例定案 |
| inventory / inventory_item、inventory_ledger | patient/device/binding/slot/药品/单位；条目类型、增减量、confirmationId、correctionId、幂等键、actor/source/time | numeric + 显式单位；库存对象随换药/换绑隔离；每次确认最多一笔领用，更正追加冲正；余额不足与单位换算策略待定 |
| notification / notification_delivery、delivery_attempt | patientId、recipientId、alertId、channel、幂等键、状态、下次尝试时间；每次投递结果 | 发出前重新核对当前授权，重试不重复制造业务通知；渠道、保留周期和供应商定案后建表 |

消息基础表也需随业务用例演进：inbox 增加已验证历史归属、处理结果和错误码，outbox 增加业务命令引用、工作器认领与终态。认领超时/重试不得重复执行任务；不能仅以 published_at 推断设备 APPLIED。业务入账确认通道仍按 ADR-004 保持未决，不扩展六主题。

### 事务、历史与查询索引

- 发布：核对依据、不可变版本/任务、outbox 同事务；设备已应用状态经合法 ACK 单独维护。
- 入账：inbox、有效确认/更正、任务结果、库存领用/冲正、告警同事务；消息幂等键和任务业务键分别唯一。业务确认在提交后执行。
- 归属：事件关联发生时的绑定纪元、计划版本与用药人，不从当前 device.patient_id 推断历史归属；保存 occurred_at 与 received_at。
- 查询：监护人当前关系、患者计划有效区间、版本任务时间、患者事件发生时间、库存对象台账时间、通知待投递时间分别设索引；不能只给 ID 列机械加索引。当前保留监护关系和设备反查索引，不维护日志查询索引。
- 归档：默认保留历史引用，未定案保留周期前不增加业务级联删除；账号归档与健康记录清理是不同用例。

## 提取候选（不持久化）

MedicationPlanCandidate 与校验结果 DTO 仍为内存候选。原文证据及待核对字段见 [候选结构](medication-plan-extraction.md)；候选不等同 plan_version 的已核对快照，也不能直接生成设备任务。

验证依据：[后端 DB-AC01 至 DB-AC05、LOG-AC01 至 LOG-AC03](../backend/acceptance.md) · [身份 IDN-R04 至 IDN-R08](../backend/src/main/java/io/github/jingxuhuan/medbox/identity/requirements.md)。迁移与测试源码均须实际运行后才能记为通过。

## V5：RBAC 与设备绑定历史（迁移源码，未执行）

- `app_role` 和 `app_permission` 以稳定代码为主键；`role_permission` 保存角色与权限的逻辑关联和联合主键。预置 USER、MANAGER 及可审查的最小默认权限集；USER 默认权限是 MANAGER 的子集。
- `user_role_assignment` 保存用户、角色、授权操作者、授予与撤销时间；部分唯一索引限制同一用户和角色最多一条未撤销记录，撤销后可再次分配并保留历史。迁移不授予任何账号角色，不创建默认管理员、密码或设备凭据。
- `device_binding` 保存 deviceId、patientId、bindingEpoch、boundBy、boundAt、unboundAt；设备/纪元唯一，部分唯一索引保证每台设备和每位用药人最多一个未结束绑定。旧 device 不改动、不回填历史；旧指针须由后续可信对账流程处理。
- 所有关联是 ID 逻辑关联，数据库不自动检查跨表存在性或角色子集、不保证设备当前指针一致；应用层处理授权、状态、并发、撤销、账号归档和换绑原子性。具体字段和权限集合见 [管理端与设备设计](management-device-design.md) 与 V5。设备数据的类型与接口由独立设计确定，本次不预设。

## V6：WebSocket 发件箱（迁移源码，未执行）

虚拟设备新消息只走 WebSocket；`message_outbox` 新增 `message_type`，新行填写消息类型并保持 `topic` 为空，旧 MQTT 行保留 topic 且消息类型为空；不引入 MQTT/WS 双协议配置。`PLAN_COMMAND` / `REMIND_COMMAND` 要求 `expires_at`，其他类型可为空；新行类型须与 JSON 信封 type 一致。WS 工作器只处理消息类型非空的行；历史待发消息不自动投递或转换，需后续明确对账。`published_at` 不代表设备已应用，业务确认与重试实现仍待开发。

## V7：设备授权会话与配对码（迁移源码，未执行）

迁移文件：[V7__device_authorization_session.sql](../backend/src/main/resources/db/migration/V7__device_authorization_session.sql)。V7 在 V1–V6 之后追加，不修改旧迁移，不回填用户或设备数据，不创建默认设备会话、配对码或 JWT。

### device_auth_session

| 字段 | 语义与约束 |
| --- | --- |
| `id` | UUID 主键；设备 JWT 中 `sid` 对应的设备授权会话 ID，和用户 `auth_session` 分离 |
| `device_id` / `binding_epoch` | 设备 ID 和签发时绑定纪元；ID 符合设备格式，纪元大于 0，均为逻辑关联 |
| `created_by` / `created_at` | 开通操作者 ID / 创建时间；应用负责验证操作者和绑定 |
| `revoked_at` / `revoked_by` / `revocation_reason` | 未撤销时均为空；撤销时记录不早于创建的时间和非空原因，`revoked_by` 可以为空，适用于系统触发的撤销 |

部分唯一索引保证每台设备最多一条**未撤销**会话；它不表示 JWT 仍有效，JWT 的 72 小时有效期由令牌验证负责。换绑或重新配对时，应用须在事务中撤销旧会话并维护当前绑定。

### device_pairing_code

| 字段 | 语义与约束 |
| --- | --- |
| `id` | UUID 主键 |
| `device_id` / `binding_epoch` / `issued_by` | 目标设备、签发时绑定纪元和签发用户 ID，均由应用校验 |
| `code_digest` | 唯一的 64 位小写十六进制 SHA-256 摘要，不存配对码原文 |
| `created_at` / `expires_at` | 创建与过期时间；到期晚于创建，且不超过创建后五分钟 |
| `consumed_at` / `session_id` | 消费时间和新设备会话 ID 同时为空或同时有值；消费时间必须在有效期内 |
| `revoked_at` | 可空；有值时不能早于创建时间 |

数据库约束不自动判断当前时间、校验逻辑关联或执行单次消费；应用须在同一事务中重新校验配对码状态、设备当前绑定和签发人的当前授权，并通过锁或条件更新防止并发消费。JWT 和配对码原文均不入库或日志。V7 迁移不实现配对、JWT 签发/续期、WebSocket 认证或撤销用例。

V1 的 `(device_id, binding_epoch, version)` 计划版本唯一约束保留；设备认证细节见 [设备鉴权设计](device-authentication-design.md)。迁移、约束测试及业务联调尚未执行。

## V8：盒端扫码配对会话与一次性 WS 票据（迁移源码，待真实 PostgreSQL 验证）

迁移文件：[V8__device_qr_pairing_session.sql](../backend/src/main/resources/db/migration/V8__device_qr_pairing_session.sql)。保留 V1–V7 原文与 `device_auth_session`，不建重复的 `device_credential` 表，不引入物理外键（CONST-10）：

- **`device` 扩展列**：新增可空 `device_kind (VIRTUAL|HARDWARE)`、`device_model`、`device_fingerprint (8位大写Hex)` 以及带默认值的 `slot_count (6)`、`status (ACTIVE|DISABLED)`，兼容 V1 旧行；匿名开码不写入 `device`，由管理端 `confirm` 原子事务建档/校验。
- **`device_pairing_session`**：保存设备特征、配对挑战/短口令/领取令牌的 SHA-256 摘要（不存明文）、180 秒有效期、状态机（`PENDING|CONFIRMED|CLAIMED|EXPIRED|CANCELLED`）、确认人/目标患者/`confirm_idempotency_key`（配合 `(confirmed_by, confirm_idempotency_key)` 局部唯一索引保证重试幂等）、确认绑定与纪元、`claim_expires_at`（支持有限时窗口内串行重领防丢包）以及逻辑关联 V7 的 `claimed_session_id`。
- **`device_ws_ticket`**：保存 30 秒一次性 WebSocket 握手票据 SHA-256 摘要、`device_id`、`session_id`（逻辑指向 `device_auth_session.id`）、`binding_epoch`、`expires_at` 与 `consumed_at`，握手时单次原子消费。

## V9：绑定确认持久化幂等与取消防重栅栏（迁移源码，待真实 PostgreSQL 验证）

迁移文件：[V9__device_binding_confirmation_idempotency.sql](../backend/src/main/resources/db/migration/V9__device_binding_confirmation_idempotency.sql)。不改动 V1–V8，不建物理外键（CONST-10），属于业务去重状态而非日志表（ADR-010）：

- **`device_binding_confirmation`**：以 `(actor_id, idempotency_key)` 唯一约束串行化同一操作者的确认提交、结果查询与取消操作；记录 `patient_id`、`request_fingerprint`、`status (PENDING|SUCCEEDED|REJECTED|CANCELLED)` 及提交后的 `binding_id`、`device_id`、`binding_epoch`、`bound_at`。
- 绑定成功结果与 `device_binding` 同事务提交；预取消先持久化 `CANCELLED` 栅栏以拦截迟到的原 `confirm` 请求；查询不到记录时由应用层返回 `UNKNOWN`，不推断失败。
