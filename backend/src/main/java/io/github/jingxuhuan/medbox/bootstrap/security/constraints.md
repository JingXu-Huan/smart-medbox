# bootstrap.security：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../../../../../../../../requirements.md) · [模块设计](../../../../../../../../../design.md) · [模块约束](../../../../../../../../../constraints.md) · [任务](../../../../../../../../../tasks.md#medbox-bootstrap-security) · [验收](../../../../../../../../../acceptance.md#medbox-bootstrap-security)

## 本包规则

- 仅开放既定 GET 健康/项目入口与两个 POST MQTT 回调，其他请求默认拒绝。
- 仅 /internal/mqtt/authn 和 /internal/mqtt/authz 忽略 CSRF；不扩大通配白名单或忽略范围。
- permitAll 只表示允许请求到达回调，当前 Controller 必须仍返回 deny。
- 真实认证与可信 actor 传播定案后才能接入；对象鉴权仍由 identity 与应用用例执行。
- 不把未定义的 401/403 等响应码当作已冻结协议；日志/响应不得泄漏凭据或堆栈。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
