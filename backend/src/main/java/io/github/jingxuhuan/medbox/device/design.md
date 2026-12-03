# 设备绑定与通信：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已实现 DeviceProtocolQuery、六主题构造器和始终拒绝的 MQTT HTTP 回调；绑定、凭据、消息客户端与下发用例尚未实现。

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
- 历史绑定、凭据、应用拒绝原因、连接代次/observedAt、outbox 领取与终止策略尚无完整结构，需新增迁移。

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
