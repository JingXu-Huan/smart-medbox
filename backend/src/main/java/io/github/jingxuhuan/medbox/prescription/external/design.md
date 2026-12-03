# prescription.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-prescription-external) · [验收](../acceptance.md#medbox-prescription-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已定义候选 DTO 与语义校验；新增 ManagementPlans 管理端方案、不可变修订、计划任务和事务 outbox 发布源码。正式处方来源/审批流、设备分发及回执入账仍未完成；本轮未执行验证。

目标：向模块外提供 处方核对与计划版本 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 RX-R01 至 RX-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | PrescriptionCommands / PrescriptionQuery | 上传来源引用、保存候选字段、人工修订与查询；返回候选/核对状态及版本信息。 |
| 待实现 | PlanCommands | 提交核对、批准、发布与暂停；输入 patientId、deviceId、预期版本、任务、时区和操作来源。 |
| 待实现 | PlanQuery | 按计划、版本与历史归属提供显式快照/任务 DTO，供 event 关联、report 查询和 agent 受控读取。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`event`、`report`、`agent`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。

## 已实现候选契约

MedicationPlanCandidate 为不可变 record，药品数组、时刻与警告列表防御性复制。Dose.quantity 为十进制字符串或 null，领域使用 BigDecimal 检查；日期使用 LocalDate。CandidatePlanValidator 返回结构化 violations 和 reviewIssues，前者阻止接受，后者要求人工补全。完整字段见 [候选数据结构](../../../../../../../../../../docs/medication-plan-extraction.md)。


## 管理端适配设计（RX-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
