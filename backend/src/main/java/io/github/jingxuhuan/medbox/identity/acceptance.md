# 身份与监护授权：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| IDN-AC01 | 未授权访问 | 给定无 ACTIVE 关系的 actor，访问另一个 patient 的对象 | 拒绝，且不返回该对象的业务字段。 |
| IDN-AC02 | 授权撤销 | 给定一次成功代办后撤销关系，再请求旧明细、导出或 Agent 查询 | 全部重新鉴权并拒绝，不复用上次允许结果。 |
| IDN-AC03 | 唯一关系与审计 | 并发激活同一监护关系并执行一次代办 | 最多一条 ACTIVE 关系；成功代办保留真实 actor、patient、source。 |
| IDN-AC04 | 既有资料升级 | 含 V2 用户资料的数据库升级到 V3 | 保留原 ID/资料/创建时间，回填账号状态与版本，不生成登录标识、密码或会话。 |
| IDN-AC05 | 凭据约束 | 写入重复规范化标识、无算法标识的密码、noop 密码、重复会话摘要或无效有效期 | 数据库拒绝；不影响业务用户 ID 与监护逻辑关联。 |
| IDN-AC06 | 会话失效 | 后续认证用例遇到已撤销/过期会话、禁用/归档账号或不一致 auth_version | 拒绝；改密/禁用与并发签发须锁定同一用户协调，不能以旧快照继续签发。此业务场景待实现。 |

证据与测试状态：SC-4；DatabaseSmokeTest 已补 IDN-AC04/05 对应迁移与字段约束测试源码，本轮未执行。IDN-AC01/02/03/06 的业务认证授权用例及测试待实现。

## medbox.identity.external

<a id="medbox-identity-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.identity.internal

<a id="medbox-identity-internal"></a>

- 模块 IDN-AC01 至 IDN-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.identity.internal.application

<a id="medbox-identity-internal-application"></a>

- IDN-AC01：拒绝，且不返回该对象的业务字段。
- IDN-AC02：全部重新鉴权并拒绝，不复用上次允许结果。
- IDN-AC03：最多一条 ACTIVE 关系；成功代办保留真实 actor、patient、source。

SC-4；数据库约束测试源码不代表认证授权用例已实现，本轮未执行。

[领域模型](internal/domain/design.md) · [端口实现](internal/infrastructure/design.md) · [分层协作](internal/design.md)

## medbox.identity.internal.domain

<a id="medbox-identity-internal-domain"></a>

- 拒绝，且不返回该对象的业务字段。
- 全部重新鉴权并拒绝，不复用上次允许结果。
- 最多一条 ACTIVE 关系；成功代办保留真实 actor、patient、source。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.identity.internal.infrastructure

<a id="medbox-identity-internal-infrastructure"></a>

- 身份缺失、跨对象访问、授权未激活或已撤销：拒绝，不能回落为演示成功。
- 并发激活相同关系：由唯一约束兜底并映射为稳定冲突结果。
- 审计写入失败：要求原子审计的业务操作回滚，不仅打印日志。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-4；新增账号迁移与约束测试源码，尚无业务授权测试，本轮未执行。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-4；V3 及 DatabaseSmokeTest 已有源码，本轮未执行迁移或测试。登录、会话验证和对象授权仍待实现，不能把数据结构验收视为认证功能通过。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。
