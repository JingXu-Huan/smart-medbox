# inventory.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-inventory-internal) · [验收](../acceptance.md#medbox-inventory-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 库存与领用台账 的实现，满足[模块规格](../requirements.md) INV-R01 至 INV-R04。其他模块不能依赖本包及子包。

已增加管理端六仓可用状态查询，无读数时明确返回 UNKNOWN/null；库存台账、领用和真实遥测仍未实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infra](infra/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

当前分层仅为职责占位；以下顺序用于后续开发，不表示已有服务或表。

## 用例顺序与事务

1. 人工库存操作先鉴权；事件领用使用 event 提供的已关联确认及可验证的患者/来源上下文。
2. 按库存对象和业务确认加载台账/幂等记录，校验单位与数量。
3. 锁定或以原子约束写入唯一领用和相应余额投影，阈值结果反馈给事务协调方。
4. 更正时追加冲正/调整引用；由 event 协调任务重算与告警，库存不反向调用 event。

recordConsumption 加入 event 的入账事务，不独立提交；补货/盘点及其操作者/来源字段在本模块事务中提交，操作日志在提交后输出。并发写入由唯一键及锁/版本控制保护。

失败约束：重复有效确认：返回既有领用结果，不再扣减。
