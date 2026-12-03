# inventory.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-inventory-external) · [验收](../acceptance.md#medbox-inventory-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已增加管理端六仓可用状态查询，无读数时明确返回 UNKNOWN/null；库存台账、领用和真实遥测仍未实现。

目标：向模块外提供 库存与领用台账 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 INV-R01 至 INV-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | InventoryCommands.recordConsumption | 输入可信调用上下文、patientId、deviceId、taskId、confirmationId、数量、单位与来源；参与调用方事务。 |
| 待实现 | InventoryCommands.replenish / reconcile | 经对象鉴权的补货与盘点，带幂等操作 ID、原因和审计来源。 |
| 待实现 | InventoryQuery | 按患者、药品/仓位与单位返回余额、台账、阈值和待核实状态 DTO。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`event`、`report`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。


## 管理端适配设计（INV-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
