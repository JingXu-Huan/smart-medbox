# 事件入账与任务结果：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

新增管理端关注事项查询及追加处置源码；设备事件生产/入账、取药确认及更正链仍未实现，查询明确标识数据链路不可用。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：[identity.external](../identity/external/design.md)、[device.external](../device/external/design.md)、[prescription.external](../prescription/external/design.md)、[inventory.external](../inventory/external/design.md)、[notification.external](../notification/external/design.md)

使用方：`report`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 入站适配解析六主题中允许的上行消息，校验来源、大小、schema 与身份一致性；不把 retained 重放当新事实。
2. 通过 device/prescription 的 external 证明绑定与历史任务，先区分不可信消息和可保留的合法迟到事实。
3. 在一个事务内登记 inbox，匹配任务，调用 inventory.external 追加领用并更新任务结果和告警；重复消息返回原结果。
4. 提交后才安排通知等外部副作用；若需要业务确认，等待协议决策落地后接入，不伪造现有通道。

事务边界：本模块是事件入账事务的协调入口；inventory 公开领用操作必须参与同一事务，失败时所有账务回滚。notification 仅登记待投递工作，实际发送在提交后。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 待实现 | DeviceEventIngestion | 接收可信认证上下文及规范化信封，返回已入账/原结果/拒绝；返回值不是已实现的 MQTT 回执。 |
| 待实现 | ConfirmationCommands | 本人确认、GUARDIAN_PROXY 代录和追加更正，保留 actorId、patientId、source、被更正记录引用。 |
| 待实现 | TaskResultQuery / EventQuery | 提供历史任务、同步完整性、异常、确认和更正链 DTO，供 report 使用统一口径。 |

## 数据与异常

- 现有 message_inbox：device_id + message_id 唯一，payload、occurred_at、received_at、processed_at。
- 后续确认/confirmation_revision、任务执行投影、alert 与幂等处理结果等结构由本模块管理；plan_task 定义归 prescription。
- 同 ID 内容一致性、原处理结果、任务确认唯一约束和历史归属需进一步迁移；仅 V1 唯一键不足以完成业务幂等。

- 同 ID 不同内容、身份/任务不匹配：拒绝并保留安全审计，不更新库存。
- 领用或告警写入失败：inbox processed_at 与任务投影一起回滚，后续可安全重试。
- 旧版本事实、连接故障或序号缺口：保留关联证据/待核实，不直接计疑似漏药。

## 待决事项

- 事件业务入账确认使用新增主题还是鉴权 HTTPS；必须先形成决策。
- 数量偏差、人工补记与更正的审核流程。
- 任务业务幂等键、同步完整性判断和疑似漏药分类细则。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。


## 2026-12-03 管理端适配

以当前新版管理端为输入；具体 HTTP 契约和事务边界见仓库 docs/management-backend-api.md。提供待关注事项查询和追加处理记录。解决仅关闭事项，暂缓为服务端当前时间加 30 分钟，时间到后查询重新可见；两者均不创建取药确认、不改库存、不增加完成次数。event.manage 仅默认授予 MANAGER。
