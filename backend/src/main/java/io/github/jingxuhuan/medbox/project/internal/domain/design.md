# project.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-project-internal-domain) · [验收](../../acceptance.md#medbox-project-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前无业务领域模型；只读工程说明由应用服务和 external.ProjectInfo 表达，保留本层占位。

业务依据：[模块规格](../../requirements.md) PRJ-R01 至 PRJ-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| 当前无业务聚合 | 领域层仅为占位；固定工程说明不需要虚构实体或仓储。 |
| ProjectInfo | 对外只读 DTO，位于 external 而非 domain。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- 当前仅依赖 device.external.DeviceProtocolQuery；没有数据库端口。
- ProjectQuery 是对外用例接口，由 internal.application 实现。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
