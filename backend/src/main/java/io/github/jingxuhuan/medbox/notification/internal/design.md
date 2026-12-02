# notification.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-notification-internal) · [验收](../acceptance.md#medbox-notification-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 通知投递 的实现，满足[模块规格](../requirements.md) NTF-R01 至 NTF-R04。其他模块不能依赖本包及子包。

当前仅有分层占位；尚无通知渠道、通知任务或 notification_delivery 迁移。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infrastructure](infrastructure/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

当前分层仅为职责占位；以下顺序用于后续开发，不表示已有服务或表。

## 用例顺序与事务

1. event 在入账事务中登记通知意图，或使用已确定的提交后可靠机制；失败恢复策略实施前明确。
2. 事务提交后的工作器领取任务，核对当前接收人授权和业务引用。
3. 通过渠道端口发送，记录稳定任务 ID、渠道响应和尝试次数。
4. 瞬时失败受限重试；撤销则停止敏感投递；人工处置由 event 的告警流程负责。

通知任务登记可加入调用方事务；外部发送只在提交后发生。渠道请求与本地状态保存不能组成数据库原子事务，需按渠道能力做稳定 ID 去重和结果对账。

失败约束：渠道超时/不确定结果：记录待对账或受限重试，不伪造送达。
