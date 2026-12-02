# agent.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-agent-external) · [验收](../acceptance.md#medbox-agent-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；没有模型客户端、提示词、工具执行或候选字段校验实现。

目标：向模块外提供 受控模型与工具编排 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 AGT-R01 至 AGT-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | CandidateExtraction | 输入已授权的来源引用和所需字段 schema，返回候选字段、来源证据及缺失/歧义；不返回 APPROVED/PUBLISHED。 |
| 待实现 | AuthorizedAssistantQuery | 输入可信上下文与受限查询意图；通过 ReportQuery 等白名单工具返回可追溯摘要。 |
| 待实现 | ToolResult / ModelFailure | 显式区分工具权限拒绝、模型超时、结构错误与部分结果，不以编造内容填补失败。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：本模块 HTTP/其他适配入口。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。
