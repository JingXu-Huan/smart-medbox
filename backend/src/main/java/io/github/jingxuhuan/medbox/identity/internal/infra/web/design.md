# identity.infra.web：认证协议适配

继承 [上级设计](../design.md) 与 [约束](constraints.md)。实现 IDN-R09 至 IDN-R13，验收 IDN-AC08 至 IDN-AC13 集中在模块 acceptance.md。

AuthenticationController 只校验 JSON 字段、映射 PasswordLoginCommand 并调用 AccountAuthentication。登录请求仅接受字符串 username/password，禁止额外的 actor/授权字段。GET me 从 SecurityContext 中取经 Bearer 过滤器确认的 AuthenticatedActor；退出只传递当前 Bearer 令牌。响应禁止缓存，失败返回稳定 code/traceId，日志只写错误码与追踪 ID。

三个精确路由与默认拒绝由 bootstrap.security 装配；不注册 local profile，不提供注册、开通或默认密码。测试执行状态维护在模块验收文档。

## 登录上下文 HTTP 扩展（待实现）

IDN-R16/17 在原登录及 `/me` 响应上追加当前角色、权限与可选用药人，不改变登录请求和现有字段；字段、空值、事务及错误见 [模块设计](../../../design.md#管理端登录上下文扩展idn-r1617adr-017待实现)。Controller 只映射用例结果，不能自行查询或决定授权；响应禁止缓存，`/me` 不回传令牌。现有源码尚未实现这些扩展。
