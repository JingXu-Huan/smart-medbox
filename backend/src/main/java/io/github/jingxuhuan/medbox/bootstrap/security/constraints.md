# bootstrap.security：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../../../../../../../../requirements.md) · [模块设计](../../../../../../../../../design.md) · [模块约束](../../../../../../../../../constraints.md) · [任务](../../../../../../../../../tasks.md#medbox-bootstrap-security) · [验收](../../../../../../../../../acceptance.md#medbox-bootstrap-security)

## 本包规则

- 本轮文本提取仅在 local profile 为精确 POST 路径建立独立安全链，要求实际远端地址为 loopback，且仅该路径忽略 CSRF；不扩大默认安全链。该入口只处理调用者文本，不访问患者记录。其他环境与后续患者业务仍保持拒绝。

- 默认安全链仅开放既定 GET 健康/项目入口与两个 POST MQTT 回调；local 额外使用独立的 loopback 文本提取链。其他请求默认拒绝。
- 默认链仅两个 MQTT 回调忽略 CSRF；local 独立链仅额外忽略精确提取路径，不扩大通配白名单。
- ADR-011：非 local 使用独立 /api/v1/auth/** 安全链，匿名仅开放 POST login/password，GET me 与 POST logout 仅接受已验证的显式 Bearer，其余拒绝。链内 STATELESS、关闭 Basic/form/默认 logout/request cache，且不接受 cookie 或 HttpSession，因此该链关闭 CSRF；不改变默认链和 local 链。
- permitAll 只表示允许请求到达回调，当前 Controller 必须仍返回 deny。
- 真实认证与可信 actor 传播经 identity.external.AccountAuthentication 接入；过滤器不得直接查询表，且不得成为 servlet 全局过滤器。对象鉴权仍由 identity 与应用用例执行。
- 不把未定义的 401/403 等响应码当作已冻结协议；日志/响应不得泄漏凭据或堆栈。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)


管理端患者路由按方法和路径逐条开放给已认证账号；不使用通配 permitAll，应用层保持对象授权。
