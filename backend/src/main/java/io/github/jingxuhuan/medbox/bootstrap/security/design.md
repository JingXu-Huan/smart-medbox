# bootstrap.security：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../../../../../../../requirements.md) · [模块设计](../../../../../../../../../design.md) · [模块约束](../../../../../../../../../constraints.md) · [任务](../../../../../../../../../tasks.md#medbox-bootstrap-security) · [验收](../../../../../../../../../acceptance.md#medbox-bootstrap-security)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

SecurityConfiguration 已定义 SecurityFilterChain。目前仅保留骨架白名单与默认拒绝，没有登录、对象权限或设备凭据实现。

| 方法/路径 | 过滤器行为 | 业务含义 |
| --- | --- | --- |
| GET /actuator/health、/actuator/health/** | permitAll | 探针，不等于所有业务健康 |
| GET /api/v1/project | permitAll | 不含敏感信息的骨架说明 |
| POST /internal/mqtt/authn、/internal/mqtt/authz | permitAll | 允许 Broker 请求回调；Controller 始终返回 deny |
| 其他请求 | denyAll | 未开放业务能力 |

## 设计与失败

@Configuration 内提供 SecurityFilterChain Bean。保持实现类包可见，默认拒绝作为未完成功能的保护。

HTTP 允许访问的回调与设备最终 ACL 是不同边界。当前任何 authn/authz POST 均只能得到 result=deny；不能通过暂时改成 allow 来完成演示。真实认证完成前不得开通设备授权。

未列出的路由应被拒绝；具体未认证/CSRF 响应码由过滤器链确定，未建立稳定错误协议前不在文档捏造 401/403 细节。

## 本地文本提取例外

localExtractionSecurity 为优先级 0 的独立链，精确匹配 /api/v1/agent/medication-plans/extract，只允许实际 remote address 为 loopback 的 POST，并仅对该路径忽略 CSRF。local 配置绑定 127.0.0.1、forward-headers-strategy=none；默认环境不注册 Controller。不得通过反向代理公开本地入口。

LocalAgentSecurityTest 以真实过滤器链验证远端/伪造转发头拒绝和本机可达；ModuleWiringTest 检查默认禁用与未知权限字段拒绝。测试源码均未执行。
