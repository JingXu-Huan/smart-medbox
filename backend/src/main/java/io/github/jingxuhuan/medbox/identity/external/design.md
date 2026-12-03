# identity.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-identity-external) · [验收](../acceptance.md#medbox-identity-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已新增账号密码登录、失败锁定、会话签发/验证/撤销及 HTTP 安全适配源码；V3/V4 迁移和本轮代码均未在本地执行验证。注册/开通、改密、邮箱/手机号验证及对象/监护授权仍未实现。

目标：向模块外提供 身份与监护授权 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 IDN-R01 至 IDN-R08。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | ObjectAuthorization | 输入可信 actorId、patientId、action、targetId；允许则继续，拒绝则返回稳定的权限错误；不返回内部实体。 |
| 待实现 | GuardianshipCommands / GuardianshipQuery | 创建待处理关系、激活、撤销和授权列表；激活凭证及同意流程实现前先定案。 |
| 已有源码，未验证 | AccountAuthentication | login(LoginCommand) 返回一次性 LoginSession；authenticate(token) 返回 AuthenticatedActor；logout(token) 撤销当前会话。不返回密码编码或会话摘要。 |
| 待实现 | 账号开通 / 改密 / 渠道验证 | 可信开通入口、密码规则、改密和邮箱/手机号验证由后续用例定义。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

PasswordLoginCommand(username, password) 为首个 LoginCommand；输入不可空，username 按 V3 规范化，password 保持原文且最多 72 UTF-8 字节。命令 toString 脱敏。新增方式定义自己的命令并注册应用层策略；不在公共服务增加 switch。

LoginSession(accessToken, tokenType, expiresAt, actorId) 是唯一允许返回原始会话令牌的 DTO，只用于成功登录响应，toString 脱敏。AuthenticatedActor(actorId, sessionId, displayName) 不包含令牌或授权断言。登录失败 INVALID_CREDENTIALS，非法输入 INVALID_INPUT，未注册方式 UNSUPPORTED_LOGIN_METHOD，会话失效 INVALID_SESSION；基础设施异常由 HTTP 适配映射为不可用，不伪装凭据错误。HTTP 的三个路由见模块 ADR-011 设计。

调用方：`device`、`prescription`、`event`、`inventory`、`report`、`agent`、`notification`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。

## 管理端上下文契约（待实现，IDN-R16/17）

在现有 `LoginSession` 的成功响应中追加 `displayName`、`roles`、`permissions`、`patients`；`/me` 保留原 `AuthenticatedActor` 字段并返回相同上下文字段。登录响应是唯一含原始用户令牌的响应，其他 DTO 不含令牌。上下文字段的结构、空列表与范围见 [模块设计](../design.md#管理端登录上下文扩展idn-r1617adr-017待实现)。实现可使用只读组合 DTO 及独立查询用例，但 `AuthenticatedActor` 不携带授权断言，跨模块不返回内部实体；后续设备用例必须通过 identity.external 的当前权限和对象授权契约复核，接口失败默认拒绝。
