# identity.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-identity-external) · [验收](../acceptance.md#medbox-identity-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；V1 已建立 app_user、guardianship、audit_log，登录和授权用例尚未实现。

目标：向模块外提供 身份与监护授权 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 IDN-R01 至 IDN-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | ObjectAuthorization | 输入可信 actorId、patientId、action、targetId；允许则继续，拒绝则返回稳定的权限错误；不返回内部实体。 |
| 待实现 | GuardianshipCommands / GuardianshipQuery | 创建待处理关系、激活、撤销和授权列表；激活凭证及同意流程实现前先定案。 |
| 待实现 | AuditRecorder | 以显式 DTO 记录 actor、对象、动作、来源和时间；接入调用方事务，不暴露 audit_log 的数据库模型。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`device`、`prescription`、`event`、`inventory`、`report`、`agent`、`notification`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。
