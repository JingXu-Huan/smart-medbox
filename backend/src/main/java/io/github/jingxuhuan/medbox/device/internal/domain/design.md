# device.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-device-internal-domain) · [验收](../../acceptance.md#medbox-device-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前领域包只有职责占位，下表是建议建模；类名、属性和聚合边界需随首个用例细化。

业务依据：[模块规格](../../requirements.md) DEV-R01 至 DEV-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| Device / BindingEpoch | 设备聚合、当前归属、单调递增的绑定纪元。 |
| BindingHistory / CredentialReference | 历史归属与凭据引用；不将密钥暴露给查询或模型。 |
| AppliedPlan / ConnectionState | APPLIED/REJECTED、版本、连接 ID 与 observedAt；连接与业务健康分开。 |
| DeviceId / CommandId | 标识值对象；稳定命令 ID 用于重试和幂等。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- DeviceRepository / BindingHistoryRepository：当前和历史绑定、并发更新。
- DeviceCredentialStore：签发/撤销凭据与安全比对。
- CommandOutboxRepository / CommandPublisher：事务入队和提交后投递；MQTT 类型不进入领域层。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
