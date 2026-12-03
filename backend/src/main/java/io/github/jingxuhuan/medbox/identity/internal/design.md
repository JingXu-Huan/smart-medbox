# identity.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-identity-internal) · [验收](../acceptance.md#medbox-identity-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 身份与监护授权 的实现，满足[模块规格](../requirements.md) IDN-R01 至 IDN-R08。其他模块不能依赖本包及子包。

已新增账号密码登录、失败锁定、会话签发/验证/撤销及 HTTP 安全适配源码；V3/V4 迁移和本轮代码均未在本地执行验证。注册/开通、改密、邮箱/手机号验证及对象/监护授权仍未实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infra](infra/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

认证现已按上述分层实现：external → AccountAuthenticationService → LoginStrategyRegistry / PasswordLoginStrategy → AuthenticationStore / PasswordVerifier / SessionTokens 端口；JDBC 与密码/令牌适配位于 infra。以下对象/监护授权流程仍是后续开发顺序。

## 用例顺序与事务

1. 从认证适配层取得 actorId，拒绝未认证业务调用。
2. 校验对象与操作，再读取本人或当前监护关系。
3. 校验关系状态并执行允许的关系变更，禁止自我授权。
4. 在业务记录中保存代办来源，事务结果确定后输出操作日志；撤销生效后使后续请求立即重新校验。

关系变更与自身操作者/来源等字段同事务提交；操作日志在提交后输出，不参与数据库事务。禁止缓存过期的“允许”结果绕过当前授权。

失败约束：身份缺失、跨对象访问、授权未激活或已撤销：拒绝，不能回落为演示成功。
