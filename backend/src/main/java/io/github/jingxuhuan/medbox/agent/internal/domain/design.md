# agent.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-agent-internal-domain) · [验收](../../acceptance.md#medbox-agent-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前 LoopLimits 已定义轮次、输入、工具数量和总时间预算；其余查询工具与正式候选存储按后续用例细化。

业务依据：[模块规格](../../requirements.md) AGT-R01 至 AGT-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| CandidateFields / FieldEvidence | 字段候选、来源片段引用、缺失与歧义。 |
| ToolName / ToolArguments | 受限工具集合与可校验参数，拒绝未知项。 |
| ModelOutputPolicy | 结构、类型和范围校验，不把置信度视为人工批准。 |
| LoopLimits | 默认 4 轮、16000 字符、每轮 4 个工具调用及 60 秒总预算；供应商 IO 另有 20 秒和 1 MiB 限制。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- ModelClient：外部模型适配，领域层不依赖 SDK。
- CandidateSchemaValidator / ToolRegistry：校验与固定工具映射，不动态加载模型指定实现。
- 跨模块查询/候选写入只通过 prescription.external、report.external；不反向要求 prescription 调用 agent。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
