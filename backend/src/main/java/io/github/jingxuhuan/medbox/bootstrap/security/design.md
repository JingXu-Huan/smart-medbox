# bootstrap.security：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../../../../../../../requirements.md) · [模块设计](../../../../../../../../../design.md) · [模块约束](../../../../../../../../../constraints.md) · [任务](../../../../../../../../../tasks.md#medbox-bootstrap-security) · [验收](../../../../../../../../../acceptance.md#medbox-bootstrap-security)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

SecurityConfiguration 已定义默认拒绝链、local 精确文本提取链及非 local 的账号 Bearer 认证链。账号密码/会话已有源码，尚未执行验证；对象权限与设备凭据仍待实现。

| 方法/路径 | 过滤器行为 | 业务含义 |
| --- | --- | --- |
| GET /actuator/health、/actuator/health/** | permitAll | 探针，不等于所有业务健康 |
| GET /api/v1/project | permitAll | 不含敏感信息的骨架说明 |
| POST /internal/mqtt/authn、/internal/mqtt/authz | permitAll | 允许 Broker 请求回调；Controller 始终返回 deny |
| POST /api/v1/auth/login/password（非 local） | permitAll，独立 STATELESS 链 | 委托 identity 验证密码，成功返回一次性 Bearer 令牌 |
| GET /api/v1/auth/me、POST /api/v1/auth/logout（非 local） | authenticated，独立 STATELESS 链 | SessionAuthenticationFilter 通过 identity.external 验证当前会话并提供 AuthenticatedActor |
| 其他请求 | denyAll | 未开放业务能力 |

## 设计与失败

@Configuration 内提供 SecurityFilterChain Bean。保持实现类包可见，默认拒绝作为未完成功能的保护。

HTTP 允许访问的回调与设备最终 ACL 是不同边界。当前任何 authn/authz POST 均只能得到 result=deny；不能通过暂时改成 allow 来完成演示。真实认证完成前不得开通设备授权。

ADR-011 的认证链优先级为 1，仅匹配 /api/v1/auth/**，按方法和路径逐条允许；STATELESS、关闭 request cache/Basic/form/默认 logout/CSRF，不使用 cookie 或 HttpSession。过滤器仅在 GET me、POST logout 读取唯一 Authorization: Bearer 头，不读取 query，验证失败返回 code/traceId，数据库错误返回 503，所有认证链响应 Cache-Control: no-store。过滤器由链内直接构造，不能额外注册为全局 servlet Filter Bean。其余业务链与 MQTT 行为不变。

可信 actor 只在当前请求 SecurityContext 中存在，过滤结束清理；过滤器只使用 identity.external，不能直接读表。对象/监护授权由后续应用用例逐次执行。SessionAuthenticationFilterTest 与 AccountAuthenticationIntegrationTest 已补源码，未执行。

未列出的路由应被拒绝；具体未认证/CSRF 响应码由过滤器链确定，未建立稳定错误协议前不在文档捏造 401/403 细节。

## 本地文本提取例外

localExtractionSecurity 为优先级 0 的独立链，精确匹配 /api/v1/agent/medication-plans/extract，只允许实际 remote address 为 loopback 的 POST，并仅对该路径忽略 CSRF。local 配置绑定 127.0.0.1、forward-headers-strategy=none；默认环境不注册 Controller。不得通过反向代理公开本地入口。

LocalAgentSecurityTest 以真实过滤器链验证远端/伪造转发头拒绝和本机可达；ModuleWiringTest 检查默认禁用与未知权限字段拒绝。测试源码均未执行。


## 管理端患者接口

非 local 的 Bearer 安全链增加明确的患者计划、提醒、关注事项、今日与图表路由（GET/POST），其余拒绝。SessionAuthenticationFilter 对全部新路由验证令牌，应用层逐次验证功能权限及患者归属。未执行安全测试。
