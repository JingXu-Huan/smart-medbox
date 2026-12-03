# agent.internal.infra：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-agent-internal-infra) · [验收](../../acceptance.md#medbox-agent-internal-infra)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现本地文本候选提取 AgentLoop、OpenAI 兼容客户端、候选工具与校验；正式身份授权、处方来源查询、候选持久化和报表工具仍待实现。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- ModelClient：外部模型适配，领域层不依赖 SDK。
- CandidateSchemaValidator / ToolRegistry：校验与固定工具映射，不动态加载模型指定实现。
- 跨模块查询/候选写入只通过 prescription.external、report.external；不反向要求 prescription 调用 agent。

- V1 无 Agent 专属表；来源与候选通过 prescription 的公开契约保存。
- 执行过程只输出独立目录中的文件日志，不建执行日志表；需要业务追溯的模型/提示词版本随候选业务数据保存，日志不包含完整原文/密钥。
- 模型供应商、提示词版本和 schema 版本应可追踪，但当前尚未实现。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

外部模型网络调用不放在长数据库事务内；取得并校验结果后，需要持久化候选时，使用短事务经 prescription 保存候选及操作者/来源字段；操作日志在提交后输出。查询工具不越过原模块事务与权限。

本轮新增 infra.openai 与 infra.web；HTTP 仅在 local/loopback 提供文本提取。正式患者接口仍需对象授权，其他适配按实际用例扩展。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。
