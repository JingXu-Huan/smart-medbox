# 身份与监护授权：需求规格

## 范围与当前状态

提供可信 actor 身份、用药对象授权和代办审计，作为所有业务入口的服务端权限依据。

V1/V2 提供基础表和逻辑关联，V3 扩展账号资料并建立登录标识、密码凭据和会话表。现已新增账号密码登录与会话源码，尚未执行迁移、构建或测试；对象/监护授权仍未实现。

已有依据：[V1__foundation.sql](../../../../../../resources/db/migration/V1__foundation.sql)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| IDN-R01 | 可信身份 | actorId 来自服务端认证上下文；patientId 是被访问对象，前端角色、授权布尔值均不能作为凭据。 |
| IDN-R02 | 当前授权 | 每次对象查询、写入、导出、Agent 工具和通知均重新核对本人身份或当前 ACTIVE 监护关系。 |
| IDN-R03 | 关系约束 | 禁止自我代办；同一 patientId、guardianId 只允许一条 ACTIVE 关系；PENDING 与 REVOKED 不授予访问权。 |
| IDN-R04 | 来源追溯与操作日志 | 代办的业务记录保留 actorId、patientId、source、occurredAt；动作、目标、结果与拒绝原因通过结构化操作日志写入独立日志目录。日志不建数据库表、不加入业务事务。 |
| IDN-R05 | 账号与身份 | app_user 是稳定业务身份，支持 ACTIVE、DISABLED、ARCHIVED；用药人与监护人是对象关系，不是互斥账号角色。旧用户不自动获得登录凭据。 |
| IDN-R06 | 登录标识与密码 | USERNAME、EMAIL、PHONE 标识按类型规范化并唯一；每账号每种标识最多一条。用户名密码作为首个登录用例，邮箱/手机号经验证且对应流程实现后才可用来登录或找回；密码只保存带算法标识的编码结果，不接受明文或 noop。 |
| IDN-R07 | 会话生命周期 | 会话仅保存随机令牌摘要，具备绝对过期、撤销、用户 auth_version 快照。认证时同时检查当前账号、凭据版本和会话；退出可撤销单会话，改密/禁用/归档使既有会话失效。 |
| IDN-R08 | 演进与并发 | V3 兼容已有资料记录，不伪造用户名或密码。账号变更、凭据失败计数/锁定与会话签发由认证应用服务在用户行锁下串行协调；账号安全变更用例仍待实现。 |

IDN-R05 至 IDN-R08 追溯 CONST-04、CONST-06、CONST-07、CONST-10。

## 首个登录用例（2026-12-02）

- IDN-R09：按登录策略注册表分派凭据校验，首个策略为 PASSWORD（用户名和密码）；新增方式只扩展命令、策略和协议入口，公共会话流程不增加分支。重复策略在启动时拒绝。
- IDN-R10：用户名去首尾空白并以 Locale.ROOT 转小写，遵循 V3 的 3–64 位 ASCII 规则；密码原样验证，长度为 1–72 个 UTF-8 字节。使用带 {bcrypt} 前缀的 BCrypt，生成成本为 12；未知编码不回退到明文。未知账号、缺少凭据、错误密码、非 ACTIVE 和锁定账号均返回相同的 INVALID_CREDENTIALS。
- IDN-R11：连续 5 次失败锁定 15 分钟，锁定期间不延长锁定；到期后的失败从 1 重新计数，成功清零。失败计数先提交再返回认证失败，不能因抛异常回滚。用户名定位后先锁 app_user，再复核标识和密码凭据，签发与计数在同一事务内完成。
- IDN-R12：签发 32 字节随机 URL-safe 令牌，仅登录成功时返回一次原文；数据库只存 SHA-256 摘要。会话绝对有效期 12 小时，仅通过 Authorization: Bearer 传递，不接受 cookie、查询参数或客户端 actorId；认证逐次核对当前状态、版本、过期与撤销，退出撤销单个会话。
- IDN-R13：开放 POST /api/v1/auth/login/password、GET /api/v1/auth/me、POST /api/v1/auth/logout。后两者需要当前有效 Bearer 会话，其他业务继续默认拒绝。错误响应提供稳定 code 和 traceId；响应禁止缓存。local 无数据库 profile 不注册认证端点，不使用内存账号或默认密码。

本轮不开放注册、账号开通、改密、邮箱/手机号验证、找回或监护授权。已有资料账号须由可信开通流程建立 USERNAME 和密码凭据；无凭据账号不能登录。入口 IP/全局限流留给网关部署，当前只实现数据库持久化的账号失败锁定，不声称已具备入口防滥用能力。IDN-R09 至 IDN-R13 追溯 CONST-01/02/04/06/07/09/10。

## medbox.identity.internal.domain 的局部需求

- IDN-R01：actorId 来自服务端认证上下文；patientId 是被访问对象，前端角色、授权布尔值均不能作为凭据。
- IDN-R02：每次对象查询、写入、导出、Agent 工具和通知均重新核对本人身份或当前 ACTIVE 监护关系。
- IDN-R03：禁止自我代办；同一 patientId、guardianId 只允许一条 ACTIVE 关系；PENDING 与 REVOKED 不授予访问权。
- IDN-R04：业务记录保留代办 actorId、patientId、source、occurredAt；操作日志写入独立日志目录，不作为业务事实存储或数据库事务参与者。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。
