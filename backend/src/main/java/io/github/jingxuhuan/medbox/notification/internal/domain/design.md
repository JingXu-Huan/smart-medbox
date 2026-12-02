# notification.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-notification-internal-domain) · [验收](../../acceptance.md#medbox-notification-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前领域包只有职责占位，下表是建议建模；类名、属性和聚合边界需随首个用例细化。

业务依据：[模块规格](../../requirements.md) NTF-R01 至 NTF-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| Notification / DeliveryAttempt | 稳定通知标识、业务引用、接收人、渠道和每次尝试。 |
| DeliveryStatus | 待发送/重试/已送达/失败/取消为拟定状态，确认转换后实现。 |
| Recipient / NotificationContent | 目标对象、接收人引用与最小消息内容。 |
| RetryPolicy | 退避、最大尝试与过期策略，具体数值待定。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- NotificationRepository：幂等登记、领取和尝试结果持久化。
- NotificationChannel：实际渠道客户端，由基础设施实现。
- Identity 授权通过 identity.external 查询，不依赖 event 内部类或告警表。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
