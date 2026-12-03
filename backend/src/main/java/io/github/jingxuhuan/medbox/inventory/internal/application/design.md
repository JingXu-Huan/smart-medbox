# inventory.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-inventory-internal-application) · [验收](../../acceptance.md#medbox-inventory-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；inventory_ledger 等表属于后续迁移，库存业务尚未实现。

本层落实 库存与领用台账 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 人工库存操作先鉴权；事件领用使用 event 提供的已关联确认及可验证的患者/来源上下文。
2. 按库存对象和业务确认加载台账/幂等记录，校验单位与数量。
3. 锁定或以原子约束写入唯一领用和相应余额投影，阈值结果反馈给事务协调方。
4. 更正时追加冲正/调整引用；由 event 协调任务重算与告警，库存不反向调用 event。

本层当前无 Java 用例实现；上面的流程是实现顺序。

## 事务、幂等和失败

recordConsumption 加入 event 的入账事务，不独立提交；补货/盘点及其操作者/来源字段在本模块事务中提交，操作日志在提交后输出。并发写入由唯一键及锁/版本控制保护。

- 重复有效确认：返回既有领用结果，不再扣减。
- 数量、单位、药品/仓位归属不匹配：拒绝或待人工核实，不静默换算。
- 余额不足或负数策略尚未定案：显式返回待处理结果，不擅自写入无法解释的库存。

允许的跨模块依赖：`identity.external`。同一数据库中的协作用例也不能直接读取对方实体或表。
