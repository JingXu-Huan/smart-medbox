# 身份与监护授权：需求规格

## 范围与当前状态

提供可信 actor 身份、用药对象授权和代办审计，作为所有业务入口的服务端权限依据。

当前 Java 仍为分层占位；V1/V2 提供基础表和逻辑关联，V3 扩展账号资料并建立登录标识、密码凭据和会话表。数据库迁移源码存在，尚未执行；登录和授权用例尚未实现。

已有依据：[V1__foundation.sql](../../../../../../resources/db/migration/V1__foundation.sql)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| IDN-R01 | 可信身份 | actorId 来自服务端认证上下文；patientId 是被访问对象，前端角色、授权布尔值均不能作为凭据。 |
| IDN-R02 | 当前授权 | 每次对象查询、写入、导出、Agent 工具和通知均重新核对本人身份或当前 ACTIVE 监护关系。 |
| IDN-R03 | 关系约束 | 禁止自我代办；同一 patientId、guardianId 只允许一条 ACTIVE 关系；PENDING 与 REVOKED 不授予访问权。 |
| IDN-R04 | 来源审计 | 代办保存 actorId、patientId、action、targetId、source、occurredAt；失败或撤销后操作也应有可追踪原因。 |
| IDN-R05 | 账号与身份 | app_user 是稳定业务身份，支持 ACTIVE、DISABLED、ARCHIVED；用药人与监护人是对象关系，不是互斥账号角色。旧用户不自动获得登录凭据。 |
| IDN-R06 | 登录标识与密码 | USERNAME、EMAIL、PHONE 标识按类型规范化并唯一；每账号每种标识最多一条。用户名密码作为首个登录用例，邮箱/手机号经验证且对应流程实现后才可用来登录或找回；密码只保存带算法标识的编码结果，不接受明文或 noop。 |
| IDN-R07 | 会话生命周期 | 会话仅保存随机令牌摘要，具备绝对过期、撤销、用户 auth_version 快照。认证时同时检查当前账号、凭据版本和会话；退出可撤销单会话，改密/禁用/归档使既有会话失效。 |
| IDN-R08 | 演进与并发 | V3 兼容已有资料记录，不伪造用户名或密码。账号变更、凭据失败计数/锁定与会话签发需由未来应用服务串行协调；表结构不等同这些安全检查已实现。 |

IDN-R05 至 IDN-R08 追溯 CONST-04、CONST-06、CONST-07、CONST-10。本次只交付数据结构，未开放注册、登录、验证、找回或会话端点。

## medbox.identity.internal.domain 的局部需求

- IDN-R01：actorId 来自服务端认证上下文；patientId 是被访问对象，前端角色、授权布尔值均不能作为凭据。
- IDN-R02：每次对象查询、写入、导出、Agent 工具和通知均重新核对本人身份或当前 ACTIVE 监护关系。
- IDN-R03：禁止自我代办；同一 patientId、guardianId 只允许一条 ACTIVE 关系；PENDING 与 REVOKED 不授予访问权。
- IDN-R04：代办保存 actorId、patientId、action、targetId、source、occurredAt；失败或撤销后操作也应有可追踪原因。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。
