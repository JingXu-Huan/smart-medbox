# 身份与监护授权：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| IDN-AC01 | 未授权访问 | 给定无 ACTIVE 关系的 actor，访问另一个 patient 的对象 | 拒绝，且不返回该对象的业务字段。 |
| IDN-AC02 | 授权撤销 | 给定一次成功代办后撤销关系，再请求旧明细、导出或 Agent 查询 | 全部重新鉴权并拒绝，不复用上次允许结果。 |
| IDN-AC03 | 唯一关系与审计 | 并发激活同一监护关系并执行一次代办 | 最多一条 ACTIVE 关系；成功代办保留真实 actor、patient、source。 |
| IDN-AC04 | 既有资料升级 | 含 V2 用户资料的数据库升级到 V3 | 保留原 ID/资料/创建时间，回填账号状态与版本，不生成登录标识、密码或会话。 |
| IDN-AC05 | 凭据约束 | 写入重复规范化标识、无算法标识的密码、noop 密码、重复会话摘要或无效有效期 | 数据库拒绝；不影响业务用户 ID 与监护逻辑关联。 |
| IDN-AC06 | 会话失效 | 后续认证用例遇到已撤销/过期会话、禁用/归档账号或不一致 auth_version | 拒绝；改密/禁用与并发签发须锁定同一用户协调，不能以旧快照继续签发。会话验证已有源码，改密/禁用/归档命令仍待实现，实际验证未执行。 |
| IDN-AC07 | 日志与业务分离 | 后续关系变更提交、拒绝或回滚 | 业务记录保留真实归属；提交后才输出成功日志，拒绝/回滚日志不伪装成功；日志不写库、不导致已提交关系回滚。该业务场景待实现。 |

证据与测试状态：SC-4；DatabaseSmokeTest 已补 IDN-AC04/05 对应迁移与字段约束测试源码，本轮未执行。IDN-AC01/02/03 的对象/监护授权仍待实现；会话源码与本轮测试依据见末尾。

## 账号密码与会话验收补充（2026-12-02）

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| IDN-AC08 | 用户名带空白/大写、正确密码 | 按规范化 USERNAME 登录；清零失败计数，更新 last_login_at，写入 12 小时会话及当前 auth_version；只返回一次原始令牌。 |
| IDN-AC09 | 错误/未知/无凭据/禁用/归档/锁定账号 | 统一 401 INVALID_CREDENTIALS，不泄漏是否存在；错误不产生会话。第 5 次失败提交锁定状态，锁定到期可重试，成功清零。 |
| IDN-AC10 | 会话有效、已撤销、已过期、版本改变或账号停用 | 有效会话获取可信 actor；其余 401。退出只撤销当前令牌，不能通过 cookie、参数或伪造 actor 认证。 |
| IDN-AC11 | 新策略、重复策略、未支持命令 | 注册新策略后复用公共会话签发；重复标识拒绝注册，未知方式明确拒绝。 |
| IDN-AC12 | local/默认环境安全边界 | local 不注册数据库认证能力；默认环境仅精确三条认证路由开放，无效 Bearer 返回 code/traceId，未知路由与 MQTT 继续拒绝业务操作。 |
| IDN-AC13 | 并发失败/正确密码/账号安全变更 | 用户行锁串行协调，失败次数不丢失；先提交的锁定或状态/版本变更由后续登录重新读取，不使用陈旧凭据签发。 |

上述为预期，实际执行状态见末尾记录；不将测试源码等同验证通过。

## medbox.identity.external

<a id="medbox-identity-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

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

[领域模型](internal/domain/design.md) · [端口实现](internal/infra/design.md) · [分层协作](internal/design.md)

## medbox.identity.internal.domain

<a id="medbox-identity-internal-domain"></a>

- 拒绝，且不返回该对象的业务字段。
- 全部重新鉴权并拒绝，不复用上次允许结果。
- 最多一条 ACTIVE 关系；成功代办保留真实 actor、patient、source。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.identity.internal.infra

<a id="medbox-identity-internal-infra"></a>

- 身份缺失、跨对象访问、授权未激活或已撤销：拒绝，不能回落为演示成功。
- 并发激活相同关系：由唯一约束兜底并映射为稳定冲突结果。
- 操作日志输出失败不回滚已提交业务；操作者、来源等业务追溯字段缺失时业务写入本身必须拒绝，不能靠日志补齐。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-4；新增账号迁移与约束测试源码，尚无业务授权测试，本轮未执行。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-4；V3 及 DatabaseSmokeTest 已有源码，本轮未执行迁移或测试。登录、会话验证和对象授权仍待实现，不能把数据结构验收视为认证功能通过。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。

## 本轮实现与实际验证记录（2026-12-02）

- 源码：PASSWORD 策略/注册表、公共会话、BCrypt/随机令牌适配、JDBC 仓储、HTTP 与独立 Bearer 安全链已落地；不新增迁移。
- 测试源码：PasswordLoginStrategyTest 覆盖规范化、失败锁定/到期、非 ACTIVE、缺少账号及密码字节上限；AccountAuthenticationServiceTest 覆盖新策略复用、失败提交、存储回滚、重复注册和非法令牌；SessionAuthenticationFilterTest 覆盖可信 principal、cookie/query/重复头拒绝及数据库失败脱敏。
- AccountAuthenticationIntegrationTest 使用真实 PostgreSQL 和 HTTP/安全链，覆盖摘要持久化、失败提交、并发失败不丢计数、锁定/到期、单会话撤销、当前版本/状态/过期失效及伪造字段拒绝。按现有 CI 的 DB_PASSWORD 环境条件启用，不使用本地演示账户；未覆盖并发改密/禁用命令（尚未实现）。
- 实际：未执行格式化、构建、测试、数据库迁移或联调。依据 AGENTS.md / CONST-09，本轮未请求推送/PR，执行验证留到该阶段；不能将上述场景标为通过。

## RBAC 验收目标（未执行）

- IDN-AC-RBAC01：USER 的默认权限均在 MANAGER 默认权限集合中；未分配角色的账号不可借迁移自动获得业务权限。
- IDN-AC-RBAC02：有功能权限但非本人、无 ACTIVE 监护关系、或设备不属于请求对象时均拒绝；MANAGER 同样不能跨对象读取。
- IDN-AC-RBAC03：撤销角色或监护关系后新请求被拒绝；客户端伪造角色/患者标志和单纯隐藏按钮均不能绕过服务端鉴权。
- IDN-AC-RBAC04：分配重复角色、权限代码重复及无效撤销时间受数据库约束；逻辑引用存在性与并发撤销由未来应用服务校验。迁移及业务测试尚未执行。
