# prescription.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-prescription-internal) · [验收](../acceptance.md#medbox-prescription-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 处方核对与计划版本 的实现，满足[模块规格](../requirements.md) RX-R01 至 RX-R04。其他模块不能依赖本包及子包。

已定义 MedicationPlanCandidate 和 CandidatePlanValidator，并实现候选语义校验；V1 已有 plan_version，处方、计划任务、核对持久化和发布用例尚未实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infra](infra/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

当前分层仅为职责占位；以下顺序用于后续开发，不表示已有服务或表。

## 用例顺序与事务

1. 鉴权并读取处方来源、候选字段和人工核对结果。
2. 构造计划与任务，验证必填字段、数量、仓号、时间范围和时区。
3. 发布时通过 device.external 核对当前绑定，分配并发安全的新版本。
4. 在同一数据库事务中保存版本及操作者/来源字段，并调用设备模块的事务性入队契约写 outbox；网络投递在提交后进行。

发布的新版本、任务定义、自身操作者/来源字段和设备 outbox 入队加入同一事务；操作日志在提交后输出；禁止 REQUIRES_NEW 把入队独立提交，禁止在事务内等待 Broker 回执。

失败约束：未核对、字段缺失、非法数量/仓号/时间或绑定变化：发布失败并给出可操作原因。
