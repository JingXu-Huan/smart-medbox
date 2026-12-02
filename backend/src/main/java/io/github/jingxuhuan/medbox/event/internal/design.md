# event.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-event-internal) · [验收](../acceptance.md#medbox-event-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 事件入账与任务结果 的实现，满足[模块规格](../requirements.md) EVT-R01 至 EVT-R05。其他模块不能依赖本包及子包。

当前仅有分层占位；V1 已有 message_inbox，任务执行投影、确认更正及告警结构尚未实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infrastructure](infrastructure/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

当前分层仅为职责占位；以下顺序用于后续开发，不表示已有服务或表。

## 用例顺序与事务

1. 入站适配解析六主题中允许的上行消息，校验来源、大小、schema 与身份一致性；不把 retained 重放当新事实。
2. 通过 device/prescription 的 external 证明绑定与历史任务，先区分不可信消息和可保留的合法迟到事实。
3. 在一个事务内登记 inbox，匹配任务，调用 inventory.external 追加领用并更新任务结果和告警；重复消息返回原结果。
4. 提交后才安排通知等外部副作用；若需要业务确认，等待协议决策落地后接入，不伪造现有通道。

本模块是事件入账事务的协调入口；inventory 公开领用操作必须参与同一事务，失败时所有账务回滚。notification 仅登记待投递工作，实际发送在提交后。

失败约束：同 ID 不同内容、身份/任务不匹配：拒绝并保留安全审计，不更新库存。
