# 设备绑定与通信：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已有设备配对、绑定、凭据及 WebSocket 握手源码；计划下发、业务入账和可靠消息链路尚未完整实现或验证。历史 MQTT 回调默认拒绝。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：[identity.external](../identity/external/design.md)

使用方：`project`、`prescription`、`event`、`report`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 管理用例先以 identity.external 逐对象鉴权，再读取绑定与设备状态。
2. 换绑时原子更新纪元、历史归属与凭据撤销；命令入队时核对绑定、版本与有效期。
3. outbox 工作器在业务事务提交后发布，重试沿用 commandId 和内容。
4. 入站事件由 event 用例统一入账；device 通过公开契约接收经关联校验的应用/连接状态变化，避免 device 与 event 的应用层互相依赖。

事务边界：绑定、历史归属及凭据撤销同事务提交；操作日志在提交后输出；DeviceCommandQueue 必须加入发布方同一事务。Broker IO 在提交后执行；发布与更新 published_at 之间允许重试，靠稳定 ID 去重。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 已实现 | DeviceProtocolQuery.topicTemplates() | 无参数，返回 List<String>，按 PLAN、REMIND、ACK、INTAKE、DEVICE、ONLINE 顺序给出六个 medbox/{id}/... 模板。 |
| 待实现 | DeviceBindingQuery / DeviceBindingCommands | 当前绑定查询、合法历史绑定核对、换绑和凭据撤销；结果包含设备、患者、纪元和归属。 |
| 待实现 | DeviceCommandQueue | 接收已核对的计划/暂停/提醒快照与稳定 commandId，加入调用方事务写 outbox；返回入队结果，不表示设备应用。 |
| 待实现 | DeviceStateCommands / DeviceStateQuery | 经校验的计划回执与连接状态更新/查询；以 commandId、bindingEpoch、planVersion、connectionId 关联。 |

## 数据与异常

- 现有 device：id、patient_id、binding_epoch、applied_plan_version、created_at。
- 现有 message_outbox：稳定 id、device_id、topic、payload、expires_at、attempts、next_attempt_at、published_at。
- V5 已提供历史绑定迁移源码，V7 提供设备授权会话和配对码摘要迁移源码；连接代次/observedAt、应用拒绝原因、outbox 领取与终止策略仍待建模。V7 未执行，不代表配对或 JWT 认证已实现。

- 回调当前始终 deny；凭据与 ACL 完成前不能开放 allow。
- 过期命令不发布；失败重试不能改变 ID、版本或内容。
- 旧版本、错误纪元、错误任务或未关联回执不得标为已应用；旧连接离线消息不覆盖新状态。

## 待决事项

- 设备凭据格式、生命周期、历史绑定迁移及并发换绑一致性。
- outbox 领取/退避/过期的持久化字段与客户端连接管理。
- 业务入账确认通道及暂停/对账细节；不得擅加第七个 topic。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。

## 当前归属与绑定历史（DEV-R05/06）

V5 的 device_binding 记录设备 ID、绑定纪元、用药人、操作人和起止时间；设备当前 patient_id/binding_epoch 是当前指针，历史事件应引用发生时的绑定纪元，而非按当前指针重算。换绑/解绑服务必须锁定相关 device 和历史行、检查 actor 功能权限及用药人对象授权，同事务关闭旧绑定、推进纪元、更新当前指针并撤销旧凭据；服务端接口和凭据已有源码，尚未完成联调。

迁移不由旧 device.patient_id 推导 bound_by/bound_at。旧指针不自动视为具备可信历史；后续可信对账流程完成前拒绝相关绑定业务。虚拟设备数据清单和接口由另一项工作设计，不在此处规定；当前跨标签页原型不能替代服务端数据流。

## 绑定查询与 V8 结果恢复（DEV-R10）

按患者查找活动绑定及最多两个当前设备指针；只有两者均为空才返回无绑定。存在活动绑定时必须恰好有一个匹配设备，其患者、设备 ID 和纪元均与历史一致，否则返回 `BINDING_HISTORY_INCONSISTENT`。结果以权限授权后的服务器数据为准，连接状态沿用连接注册表。

确认结果查询和取消优先读取 V9 状态。V9 记录不存在时按 actor 和幂等键查找 V8 已确认/已领取会话，校验患者后返回原成功结果；取消前执行相同检查，不能写入与既成事实冲突的取消栅栏。存在互相矛盾的 V8 成功与 V9 取消/拒绝时拒绝并要求对账。上线 V9 的过程中必须停止旧版确认写入或协调实例统一升级；旧版本不使用 V9 栅栏，不能与新版安全取消并行运行。本设计仅补源码，迁移及并发验证未执行。

## WebSocket 发件箱兼容迁移（DEV-R07）

V6 新增 `message_outbox.message_type`，新 WebSocket 消息以非空 `message_type` 和空 `topic` 区分，信封 `payload.type` 必须与该值一致；新出站应用仅使用 WebSocket，不增加传输协议配置或 MQTT 消息入口。仅 `PLAN_COMMAND`、`REMIND_COMMAND` 强制 `expires_at`，其他类型可为空。设备合法性、消息身份、过期及权限仍由应用层验证。

历史行保留 `topic` 且 `message_type` 为空，不猜测消息类型、不转换、不删除；新 WebSocket 工作器必须过滤 `message_type IS NOT NULL`，旧行的处理由后续受控对账决定。`published_at` 只表达传输发送状态，不是设备应用或业务确认；发送与计划应用确认应分别设计，重连按协议对账。新增索引仅覆盖未发布 WebSocket 消息。V6 不实现 WS 工作器、设备认证或 PLAN_ACK 处理。

## 设备可靠上报与认证（DEV-R08）

设备 JWT 三天有效并定时续期；签发、续期和握手均核查设备与当前绑定，提供服务端撤销依据，换绑/禁用后立即拒绝。浏览器通过一次性 ws-ticket 完成 WSS 握手、通过 HTTPS 续期；不将令牌写入 URL、日志或源码。业务上行使用 IndexedDB 原子持久化、可靠队列和稳定消息 ID，服务端提交后 ACK；不同消息处理模型由业务模块自行约束。计划的 APPLIED 只能在验证、持久化及调度切换完成后产生，服务端处理回执后才标记已应用。业务通信及可靠上报仍待实现和验证。

## 已选择的设备 JWT 方案（DEV-R09）

虚拟设备出码，管理用户登录、选人、预检并确认后，设备凭独立 claimToken 领取 72 小时 JWT。设备通过 HTTPS 将 JWT 交换为 30 秒一次性 ws-ticket，以 WebSocket 子协议完成握手；续期使用 HTTPS 并先保存新 JWT。配对与授权会话只存身份引用、时间和摘要，不存原始 JWT/配对码。撤销和换绑必须阻断续期、消息及连接；并发续期和回复丢失按 [设备鉴权设计](../../../../../../../../../docs/device-authentication-design.md) 处理。接口和迁移已有源码，尚未联调验证。

## 2026-12-03 管理端适配

以当前新版管理端为输入；具体 HTTP 契约和事务边界见仓库 docs/management-backend-api.md。公开绑定锁定及计划命令事务入队契约；通过当前 device 指针和 device_binding 双重校验，拒绝失效纪元。提醒设置保存在独立业务配置表，乐观版本控制；保存不等于已应用。
