# 受控模型与工具编排：验收规格

## 模块行为场景

新增 AGT-AC04 至 AGT-AC09 见 [文本提取验收](../../../../../../../../../docs/medication-plan-extraction.md)，覆盖工具修正、未知字段、错误预算与本地入口；所有运行结果在实际验证后记录。

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| AGT-AC01 | 人工门槛 | 模型返回看似完整的候选字段 | 仅保存为待核对候选，无法直接发布计划。 |
| AGT-AC02 | 工具限制 | 模型请求自由 SQL、未知工具或伪造 actorId | 拒绝执行，可信身份不受模型参数影响。 |
| AGT-AC03 | 失败与撤销 | 调用超时或在下一次工具调用前撤销授权 | 提供失败/人工路径，撤销后的调用拒绝且不回传业务数据。 |

证据与测试状态：SC-1、SC-4；20 份合成处方与至少 16 份关键字段正确是验收目标，尚未实测。

## medbox.agent.external

<a id="medbox-agent-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.agent.internal

<a id="medbox-agent-internal"></a>

- 模块 AGT-AC01 至 AGT-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.agent.internal.application

<a id="medbox-agent-internal-application"></a>

- AGT-AC01：仅保存为待核对候选，无法直接发布计划。
- AGT-AC02：拒绝执行，可信身份不受模型参数影响。
- AGT-AC03：提供失败/人工路径，撤销后的调用拒绝且不回传业务数据。

SC-1、SC-4；20 份合成处方与至少 16 份关键字段正确是验收目标，尚未实测。

[领域模型](internal/domain/design.md) · [端口实现](internal/infrastructure/design.md) · [分层协作](internal/design.md)

## medbox.agent.internal.domain

<a id="medbox-agent-internal-domain"></a>

- 仅保存为待核对候选，无法直接发布计划。
- 拒绝执行，可信身份不受模型参数影响。
- 提供失败/人工路径，撤销后的调用拒绝且不回传业务数据。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.agent.internal.infrastructure

<a id="medbox-agent-internal-infrastructure"></a>

- 超时、配额、无效 JSON/schema：明确失败，保留人工输入和直接查询入口。
- 提示注入、任意 SQL/代码或未知工具：拒绝执行并记录最小错误上下文。
- 工具调用前授权已撤销：拒绝，不能使用先前的允许结果。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-1、SC-4；20 份合成处方与至少 16 份关键字段正确是验收目标，尚未实测。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-1、SC-4；20 份合成处方与至少 16 份关键字段正确是验收目标，尚未实测。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。
