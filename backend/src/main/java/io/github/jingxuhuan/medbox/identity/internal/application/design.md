# identity.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-identity-internal-application) · [验收](../../acceptance.md#medbox-identity-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已新增账号密码登录、失败锁定、会话签发/验证/撤销及 HTTP 安全适配源码；V3/V4 迁移和本轮代码均未在本地执行验证。注册/开通、改密、邮箱/手机号验证及对象/监护授权仍未实现。

本层落实 身份与监护授权 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 从认证适配层取得 actorId，拒绝未认证业务调用。
2. 校验对象与操作，再读取本人或当前监护关系。
3. 校验关系状态并执行允许的关系变更，禁止自我授权。
4. 在业务记录中保存代办来源，事务结果确定后输出操作日志；撤销生效后使后续请求立即重新校验。

上面的对象/监护授权流程仍待实现。本轮已有 AccountAuthenticationService、LoginStrategyRegistry、PasswordLoginStrategy 和三个适配端口。

登录与会话签发/验证/撤销按 [模块认证事务](../../design.md#认证事务与后续安全变更) 实施，对应 IDN-R05 至 IDN-R13。独立 authenticationTransactions 使用 REQUIRES_NEW 与 10 秒事务上限；拒绝登录先提交计数再抛异常，签发失败整体回滚。策略成功必须持有 app_user 锁，公共服务只接受 ACTIVE 快照。PasswordLoginStrategy 在用户锁内验证，固定 5 次/15 分钟锁定；SessionTokens 仅负责随机值与摘要，不决定会话有效期。改密与对象/监护授权仍待实现。

## 事务、幂等和失败

关系变更与自身操作者/来源等字段同事务提交；操作日志在提交后输出，不参与数据库事务。禁止缓存过期的“允许”结果绕过当前授权。

- 身份缺失、跨对象访问、授权未激活或已撤销：拒绝，不能回落为演示成功。
- 并发激活相同关系：由唯一约束兜底并映射为稳定冲突结果。
- 操作日志输出失败不回滚已提交业务；业务记录缺少必要操作者/来源时拒绝业务写入。

允许的跨模块依赖：无。同一数据库中的协作用例也不能直接读取对方实体或表。
