# agent.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-agent-internal-application) · [验收](../../acceptance.md#medbox-agent-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现本地文本候选提取 AgentLoop、OpenAI 兼容客户端、候选工具与校验；正式身份授权、处方来源查询、候选持久化和报表工具仍待实现。

本层落实 受控模型与工具编排 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 以 identity.external 校验对象访问，从 prescription.external 获取所需最小来源数据。
2. 组装受限提示、结构 schema 与白名单，设置调用次数/时间/大小预算。
3. 模型响应经字段、类型、范围和工具参数校验；每个工具重新校验授权，调用 prescription/report 的 external。
4. 保存候选需经 prescription 的候选写入契约，保持待人工核对；查询摘要附业务来源，模型失败转人工录入或直接查询。

当前 AgentLoop 实现调用者文本的候选提取；上面的来源鉴权、持久化与授权查询是后续正式用例，不由本地原型模拟。

## 事务、幂等和失败

外部模型网络调用不放在长数据库事务内；取得并校验结果后，需要持久化候选时，使用短事务经 prescription 保存候选及操作者/来源字段；操作日志在提交后输出。查询工具不越过原模块事务与权限。

- 超时、配额、无效 JSON/schema：明确失败，保留人工输入和直接查询入口。
- 提示注入、任意 SQL/代码或未知工具：拒绝执行并记录最小错误上下文。
- 工具调用前授权已撤销：拒绝，不能使用先前的允许结果。

允许的跨模块依赖：`identity.external`、`prescription.external`、`report.external`。同一数据库中的协作用例也不能直接读取对方实体或表。
