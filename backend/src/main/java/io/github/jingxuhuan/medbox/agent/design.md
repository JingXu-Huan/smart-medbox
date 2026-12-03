# 受控模型与工具编排：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已实现本地文本候选提取 AgentLoop、OpenAI 兼容客户端、候选工具与校验；正式身份授权、处方来源查询、候选持久化和报表工具仍待实现。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

本轮实现设计见 [AgentLoop 与候选结构](../../../../../../../../../docs/medication-plan-extraction.md)：应用层通过模型端口和候选解析端口执行有界循环；基础设施适配 Chat Completions；处方模块经 external 提供候选与校验契约。原有授权查询/持久化属于后续用例，本轮仅处理调用者主动提供的文本。

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：[identity.external](../identity/external/design.md)、[prescription.external](../prescription/external/design.md)、[report.external](../report/external/design.md)

使用方：当前无其他业务模块使用；由本模块入口提供能力。。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 以 identity.external 校验对象访问，从 prescription.external 获取所需最小来源数据。
2. 组装受限提示、结构 schema 与白名单，设置调用次数/时间/大小预算。
3. 模型响应经字段、类型、范围和工具参数校验；每个工具重新校验授权，调用 prescription/report 的 external。
4. 保存候选需经 prescription 的候选写入契约，保持待人工核对；查询摘要附业务来源，模型失败转人工录入或直接查询。

事务边界：外部模型网络调用不放在长数据库事务内；取得并校验结果后，需要持久化候选时，使用短事务经 prescription 保存候选及操作者/来源字段；操作日志在提交后输出。查询工具不越过原模块事务与权限。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 已实现（文本原型） | MedicationPlanExtraction.extract(ExtractionRequest) | 调用者文本、IANA 时区与可选参考日期 → 待人工核对候选、缺失项、模型/提示词版本及轮次；不持久化或发布。 |
| 待实现 | AuthorizedAssistantQuery | 输入可信上下文与受限查询意图；通过 ReportQuery 等白名单工具返回可追溯摘要。 |
| 已实现（文本原型） | ExtractionResult / ExtractionException | 成功仅 PENDING_REVIEW；失败返回稳定代码，不附原文、供应商正文或密钥。正式授权查询仍待实现。 |

## 数据与异常

- V1 无 Agent 专属表；来源与候选通过 prescription 的公开契约保存。
- 执行过程只输出独立目录中的文件日志，不建执行日志表；需要业务追溯的模型/提示词版本随候选业务数据保存，日志不包含完整原文/密钥。
- 模型供应商、提示词版本和 schema 版本应可追踪，但当前尚未实现。

- 超时、配额、无效 JSON/schema：明确失败，保留人工输入和直接查询入口。
- 提示注入、任意 SQL/代码或未知工具：拒绝执行并记录最小错误上下文。
- 工具调用前授权已撤销：拒绝，不能使用先前的允许结果。

## 待决事项

- 外部模型供应商、凭据注入、脱敏和保留策略。
- 字段 schema、来源证据格式与执行预算。
- 工具白名单、结果脱敏、提示词版本和文件日志字段。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。
