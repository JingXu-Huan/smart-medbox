# 身份与监护授权：需求规格

## 范围与当前状态

提供可信 actor 身份、用药对象授权和代办审计，作为所有业务入口的服务端权限依据。

当前仅有分层占位；V1 已建立 app_user、guardianship、audit_log，登录和授权用例尚未实现。

已有依据：[V1__foundation.sql](../../../../../../resources/db/migration/V1__foundation.sql)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| IDN-R01 | 可信身份 | actorId 来自服务端认证上下文；patientId 是被访问对象，前端角色、授权布尔值均不能作为凭据。 |
| IDN-R02 | 当前授权 | 每次对象查询、写入、导出、Agent 工具和通知均重新核对本人身份或当前 ACTIVE 监护关系。 |
| IDN-R03 | 关系约束 | 禁止自我代办；同一 patientId、guardianId 只允许一条 ACTIVE 关系；PENDING 与 REVOKED 不授予访问权。 |
| IDN-R04 | 来源审计 | 代办保存 actorId、patientId、action、targetId、source、occurredAt；失败或撤销后操作也应有可追踪原因。 |

## medbox.identity.internal.domain 的局部需求

- IDN-R01：actorId 来自服务端认证上下文；patientId 是被访问对象，前端角色、授权布尔值均不能作为凭据。
- IDN-R02：每次对象查询、写入、导出、Agent 工具和通知均重新核对本人身份或当前 ACTIVE 监护关系。
- IDN-R03：禁止自我代办；同一 patientId、guardianId 只允许一条 ACTIVE 关系；PENDING 与 REVOKED 不授予访问权。
- IDN-R04：代办保存 actorId、patientId、action、targetId、source、occurredAt；失败或撤销后操作也应有可追踪原因。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。
