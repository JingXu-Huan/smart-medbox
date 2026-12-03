# 处方核对与计划版本：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已定义候选 DTO 与语义校验；新增 ManagementPlans 管理端方案、不可变修订、计划任务和事务 outbox 发布源码。正式处方来源/审批流、设备分发及回执入账仍未完成；本轮未执行验证。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：[identity.external](../identity/external/design.md)、[device.external](../device/external/design.md)

使用方：`event`、`report`、`agent`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 鉴权并读取处方来源、候选字段和人工核对结果。
2. 构造计划与任务，验证必填字段、数量、仓号、时间范围和时区。
3. 发布时通过 device.external 核对当前绑定，分配并发安全的新版本。
4. 在同一数据库事务中保存版本及操作者/来源字段，并调用设备模块的事务性入队契约写 outbox；网络投递在提交后进行。

事务边界：发布的新版本、任务定义、自身操作者/来源字段和设备 outbox 入队加入同一事务；操作日志在提交后输出；禁止 REQUIRES_NEW 把入队独立提交，禁止在事务内等待 Broker 回执。

## 对外契约

本轮增加 MedicationPlanCandidate、CandidatePlanValidator、CandidateValidation，供 Agent 模块通过 external 调用；语义校验由本模块应用服务委托领域策略。候选不持久化、不形成计划版本，详见 [候选结构](../../../../../../../../../docs/medication-plan-extraction.md)。

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 待实现 | PrescriptionCommands / PrescriptionQuery | 上传来源引用、保存候选字段、人工修订与查询；返回候选/核对状态及版本信息。 |
| 待实现 | PlanCommands | 提交核对、批准、发布与暂停；输入 patientId、deviceId、预期版本、任务、时区和操作来源。 |
| 待实现 | PlanQuery | 按计划、版本与历史归属提供显式快照/任务 DTO，供 event 关联、report 查询和 agent 受控读取。 |

## 数据与异常

- 现有 plan_version：唯一键 device_id + binding_epoch + version，含 status、timezone、snapshot、effective_at、valid_until。
- 后续 prescription、plan_task 及核对记录由本模块拥有，字段与索引需新增 Flyway 迁移。
- message_outbox 由 device 管理，处方模块通过 external 入队；不直接操作该表。

- 未核对、字段缺失、非法数量/仓号/时间或绑定变化：发布失败并给出可操作原因。
- 并发发布：乐观并发或唯一约束拒绝冲突，不能覆盖旧快照。
- 投递失败：保留已提交版本和 outbox 待重试，不伪造设备已应用。

## 待决事项

- 人工批准角色、取消入口与状态转换表的完整细节。
- 暂停/恢复的服务端状态表达与对账流程；MQTT PAUSE 已有协议约束。
- 来源文件存储、敏感原文保留期限与访问策略。
- 逻辑 planId、plan_version 行 ID 与跨版本 taskId 的对应关系；标识类型已确定为 UUID，V1 尚未完整表达映射。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。

## 按设备绑定纪元分配版本（RX-R-DEVICE-VERSION）

服务端将计划版本范围定义为 `(device_id, binding_epoch)`，不同 `planId` 共用同一序列；V1 的 UNIQUE(device_id, binding_epoch, version) 已匹配，不改旧迁移。发布用例锁住 device 当前行，重新检查绑定及权限，再在同一事务读取该纪元最高版本并分配下一个版本，持久化不可变快照及 outbox；唯一约束作为并发兜底。新纪元独立从 1 起。前端须将已应用版本高水位随设备状态持久化，包括 PAUSE/CANCEL，不能因为当前计划为空而重置；重复 commandId 返回既有处理结果，不能误报旧版本错误；同一纪元同版本重连对账时，相同内容应无副作用回 APPLIED，内容冲突拒绝。previousVersion 指上一版已发布快照，不代表设备已经应用。旧快照保留、不猜测 planId。尚未实现/测试。


## 2026-12-03 管理端适配

以当前新版管理端为输入；具体 HTTP 契约和事务边界见仓库 docs/management-backend-api.md。多药品计划采用服务端 UUID、十进制字符串、每日时点、起止日期、IANA 时区及人工核对声明。保存、启停与发布均逐次验证 plan.manage；不可变修订保留 actor/source。发布汇总所有启用方案为单一设备快照，防止 REPLACE 覆盖其他方案；同仓不同药品的重叠日期拒绝发布。设备版本按绑定纪元递增，版本、任务、outbox 同事务。
