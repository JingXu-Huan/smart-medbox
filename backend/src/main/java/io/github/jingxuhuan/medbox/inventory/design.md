# 库存与领用台账：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已增加管理端六仓可用状态查询，无读数时明确返回 UNKNOWN/null；库存台账、领用和真实遥测仍未实现。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：[identity.external](../identity/external/design.md)

使用方：`event`、`report`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 人工库存操作先鉴权；事件领用使用 event 提供的已关联确认及可验证的患者/来源上下文。
2. 按库存对象和业务确认加载台账/幂等记录，校验单位与数量。
3. 锁定或以原子约束写入唯一领用和相应余额投影，阈值结果反馈给事务协调方。
4. 更正时追加冲正/调整引用；由 event 协调任务重算与告警，库存不反向调用 event。

事务边界：recordConsumption 加入 event 的入账事务，不独立提交；补货/盘点及其操作者/来源字段在本模块事务中提交，操作日志在提交后输出。并发写入由唯一键及锁/版本控制保护。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 待实现 | InventoryCommands.recordConsumption | 输入可信调用上下文、patientId、deviceId、taskId、confirmationId、数量、单位与来源；参与调用方事务。 |
| 待实现 | InventoryCommands.replenish / reconcile | 经对象鉴权的补货与盘点，带幂等操作 ID、原因和审计来源。 |
| 待实现 | InventoryQuery | 按患者、药品/仓位与单位返回余额、台账、阈值和待核实状态 DTO。 |

## 数据与异常

- V1 没有库存表；后续 inventory_ledger 与余额/阈值结构需新增迁移。
- 唯一约束应覆盖业务确认的有效领用，而非仅 deviceId + messageId。
- numeric 精度、库存对象键与修订引用结构需定案后迁移；不直接查询 event 的确认表。

- 重复有效确认：返回既有领用结果，不再扣减。
- 数量、单位、药品/仓位归属不匹配：拒绝或待人工核实，不静默换算。
- 余额不足或负数策略尚未定案：显式返回待处理结果，不擅自写入无法解释的库存。

## 待决事项

- 库存按药品、设备仓位还是二者组合建模。
- numeric 精度、缺货/负数处理、盘点差异审批和阈值。
- 数量偏差复核通过后如何产生有效领用及修正。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。


## 2026-12-03 管理端适配

以当前新版管理端为输入；具体 HTTP 契约和事务边界见仓库 docs/management-backend-api.md。管理端六仓余量公开查询在真实库存/遥测链路未接入时返回 UNKNOWN、数量/容量/单位为 null；不得写死 30 粒容量或将无数据解释为空仓。
