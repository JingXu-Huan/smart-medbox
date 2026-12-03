# prescription.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-prescription-internal-application) · [验收](../../acceptance.md#medbox-prescription-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已定义候选 DTO 与语义校验；新增 ManagementPlans 管理端方案、不可变修订、计划任务和事务 outbox 发布源码。正式处方来源/审批流、设备分发及回执入账仍未完成；本轮未执行验证。

本层落实 处方核对与计划版本 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 鉴权并读取处方来源、候选字段和人工核对结果。
2. 构造计划与任务，验证必填字段、数量、仓号、时间范围和时区。
3. 发布时通过 device.external 核对当前绑定，分配并发安全的新版本。
4. 在同一数据库事务中保存版本及操作者/来源字段，并调用设备模块的事务性入队契约写 outbox；网络投递在提交后进行。

本层已有本轮管理端适配用例；上面涉及其他业务的完整流程仍为后续实现顺序。

## 事务、幂等和失败

发布的新版本、任务定义、自身操作者/来源字段和设备 outbox 入队加入同一事务；操作日志在提交后输出；禁止 REQUIRES_NEW 把入队独立提交，禁止在事务内等待 Broker 回执。

- 未核对、字段缺失、非法数量/仓号/时间或绑定变化：发布失败并给出可操作原因。
- 并发发布：乐观并发或唯一约束拒绝冲突，不能覆盖旧快照。
- 投递失败：保留已提交版本和 outbox 待重试，不伪造设备已应用。

允许的跨模块依赖：`identity.external`、`device.external`。同一数据库中的协作用例也不能直接读取对方实体或表。

## 本轮实现

CandidatePlanValidationService 实现 external.CandidatePlanValidator，把公开 DTO 映射为本模块领域字段后调用 CandidatePlanPolicy。该用例没有网络、数据库事务或批准副作用。上面的核对/发布流程仍待实现。


## 管理端适配设计（RX-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。


## 本轮源码责任

ManagementPlanService 以排期行为入口，用持久化幂等键和排期行锁串行化修订，再经 DevicePlanGateway 锁当前设备行；计划版本、任务、outbox 和成功幂等结果同事务。方案启停采用追加修订，设备版本跨方案共用。
