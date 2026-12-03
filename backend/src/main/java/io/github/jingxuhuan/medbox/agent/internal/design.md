# agent.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-agent-internal) · [验收](../acceptance.md#medbox-agent-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 受控模型与工具编排 的实现，满足[模块规格](../requirements.md) AGT-R01 至 AGT-R04。其他模块不能依赖本包及子包。

已实现本地文本候选提取 AgentLoop、OpenAI 兼容客户端、候选工具与校验；正式身份授权、处方来源查询、候选持久化和报表工具仍待实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infra](infra/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

当前分层仅为职责占位；以下顺序用于后续开发，不表示已有服务或表。

## 用例顺序与事务

1. 以 identity.external 校验对象访问，从 prescription.external 获取所需最小来源数据。
2. 组装受限提示、结构 schema 与白名单，设置调用次数/时间/大小预算。
3. 模型响应经字段、类型、范围和工具参数校验；每个工具重新校验授权，调用 prescription/report 的 external。
4. 保存候选需经 prescription 的候选写入契约，保持待人工核对；查询摘要附业务来源，模型失败转人工录入或直接查询。

外部模型网络调用不放在长数据库事务内；取得并校验结果后，需要持久化候选时，使用短事务经 prescription 保存候选及操作者/来源字段；操作日志在提交后输出。查询工具不越过原模块事务与权限。

失败约束：超时、配额、无效 JSON/schema：明确失败，保留人工输入和直接查询入口。
