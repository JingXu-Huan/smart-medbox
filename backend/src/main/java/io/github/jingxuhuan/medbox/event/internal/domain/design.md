# event.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-event-internal-domain) · [验收](../../acceptance.md#medbox-event-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前领域包只有职责占位，下表是建议建模；类名、属性和聚合边界需随首个用例细化。

业务依据：[模块规格](../../requirements.md) EVT-R01 至 EVT-R05。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| TaskExecution / EventFact | 任务结果投影与不可覆盖的事件事实。 |
| ConfirmationRevision | 确认及其更正链，包含 actor、patient、source 和修订依据。 |
| EventIdentity / TaskIdentity | 消息幂等键和业务任务键，分别防传输重试与重复领用。 |
| ReconciliationPolicy / Alert | 同步完整性、疑似漏药判定与待核实异常。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- InboxRepository：唯一写入、原内容/结果读取与原子处理标记。
- TaskExecutionRepository / ConfirmationRepository：任务投影、事实和追加更正。
- AlertRepository / Clock：告警与明确时钟；外部模块只经 external 调用。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
