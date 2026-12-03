# 身份与监护授权：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已新增账号密码登录、失败锁定、会话签发/验证/撤销及 HTTP 安全适配源码；V3/V4 迁移和本轮代码均未在本地执行验证。注册/开通、改密、邮箱/手机号验证及对象/监护授权仍未实现。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：无业务模块依赖。

使用方：`device`、`prescription`、`event`、`inventory`、`report`、`agent`、`notification`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 从认证适配层取得 actorId，拒绝未认证业务调用。
2. 校验对象与操作，再读取本人或当前监护关系。
3. 校验关系状态并执行允许的关系变更，禁止自我授权。
4. 在业务记录中保存代办来源，事务结果确定后输出操作日志；撤销生效后使后续请求立即重新校验。

事务边界：关系变更与自身操作者/来源等字段同事务提交；操作日志在提交后输出，不参与数据库事务。禁止缓存过期的“允许”结果绕过当前授权。

## 对外契约

### 本轮账号密码方案（ADR-011）

AccountAuthentication 提供 login(LoginCommand)、authenticate(token)、logout(token)，显式返回 LoginSession / AuthenticatedActor；只有 LoginSession 包含一次性原始令牌，禁止将其写日志。PasswordLoginCommand 是首个命令，LoginStrategyRegistry 通过方法名分派，重复方法启动失败。

PasswordLoginStrategy 在公共 TransactionTemplate 内定位并锁定用户，复核 USERNAME/密码凭据，使用 PasswordVerifier 匹配。未知/错误/禁用/锁定统一返回空结果；失败次数在事务内更新，公共服务在提交后转换为 INVALID_CREDENTIALS，防止回滚失败计数。成功时清零计数并写 last_login_at；服务通过 SessionTokens 签发 32 字节令牌，保存摘要、auth_version 和 12 小时到期时间。整个事务中保持用户锁，密码验证不使用事务外旧快照。

JdbcAuthenticationStore 只访问 identity 的四张表。认证用条件 UPDATE ... FROM app_user 同时验证会话撤销/过期、账号 ACTIVE 和当前版本，并更新 last_seen_at，不延长 expires_at。退出只按当前摘要撤销。默认数据库 READ COMMITTED 语句快照作为认证边界，不承诺终止已授权的在途请求。

HTTP：POST /api/v1/auth/login/password 接受仅含 username/password 的 JSON；GET /api/v1/auth/me 返回可信 actorId/sessionId/displayName；POST /api/v1/auth/logout 返回 204。独立 STATELESS 安全链只读显式 Bearer，不读取 cookie 或 query，不注册 Basic/form login；该链关闭 CSRF，其他链保留原策略。请求缺字段/类型不符/未知字段返回 400 INVALID_INPUT，登录失败 401 INVALID_CREDENTIALS，会话失败 401 INVALID_SESSION，基础设施失败 503 AUTHENTICATION_UNAVAILABLE；均含 traceId，禁止缓存。账号/密码/摘要/令牌不输出到日志。

参数、范围及实际验收以 IDN-R09 至 IDN-R13 和 ADR-011 为准。无新增表或迁移，local 不注册真实认证组件。注册和开通不在本轮，受信任流程建好凭据后才能登录。

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 待实现 | ObjectAuthorization | 输入可信 actorId、patientId、action、targetId；允许则继续，拒绝则返回稳定的权限错误；不返回内部实体。 |
| 待实现 | GuardianshipCommands / GuardianshipQuery | 创建待处理关系、激活、撤销和授权列表；激活凭证及同意流程实现前先定案。 |

## 数据与异常

- V3 的 app_user：稳定身份、展示名、状态、auth_version、创建/更新时间、最近登录/归档时间；ACTIVE 不自动赋予登录资格。
- user_login_identifier 按 USERNAME/EMAIL/PHONE 保存规范化唯一值；每账号每种类型一条。用户名密码为首个用例，邮箱/手机号经过完整验证流程后才可用。
- user_password_credential 独立存放带算法标识的密码编码、失败计数、临时锁定及变更时间，不保存明文或 noop。auth_session 只保存随机令牌摘要、账号认证版本、过期及撤销依据。
- 现有 guardianship：状态检查、自我代办检查、ACTIVE 部分唯一索引；关系变更仓储仍待实现；认证仓储仅访问身份/标识/凭据/会话四表。
- V4 安全移除历史空 audit_log，非空时保留记录并停止迁移；操作日志不再建表。业务操作者/来源字段由所属业务记录保存。

字段、约束、规范化规则、后续实体与升级路径以 [数据模型](../../../../../../../../../docs/data-model.md) / ADR-009 为基线，追溯 IDN-R05 至 IDN-R08。V3 不回填默认密码或登录标识，不改变业务用户 ID，也不把患者/监护人固化为互斥角色。

## 认证事务与后续安全变更

1. 用规范化 USERNAME 定位账号，先锁 app_user，再复核标识与凭据。验证账号 ACTIVE、凭据未锁定并匹配密码；失败提交计数后统一拒绝。EMAIL/PHONE 入口未开放，完整渠道验证后才能接入。
2. 成功签发在同一事务内保持 app_user 行锁，读取当前 auth_version；重置失败计数，记录 last_login_at，并保存当前版本的会话摘要。参数与传递方式见 ADR-011，不使用事务外旧密码快照。
3. 每次认证查会话未撤销且未绝对过期、账号 ACTIVE、认证版本相同；取可信 actorId，再执行当前对象授权。使用时间更新不延长绝对到期时间。
4. 注销已有会话撤销时间和原因写入。后续改密、禁用、归档命令必须与登录签发使用同一用户行锁顺序，递增 auth_version 使旧会话失效；本轮只实现当前状态/版本检查，尚未实现这些安全变更命令。资料更新维护 updated_at；归档保留业务 ID 与历史关联，暂不释放标识。

登录失败发生在无可信 actor 的阶段，日志只记录 code/traceId，不能伪造用户；认证过程只输出独立目录中的文件日志，不建认证事件日志表。渠道验证/找回凭证属于有效性与防重放的业务状态，在对应流程定案后建模。认证已有源码并开放 ADR-011 的三条精确路由，不放开其他业务路径。

- 身份缺失、跨对象访问、授权未激活或已撤销：拒绝，不能回落为演示成功。
- 并发激活相同关系：由唯一约束兜底并映射为稳定冲突结果。
- 操作日志输出失败不回滚已提交业务；业务记录缺少必要操作者/来源时拒绝业务写入。

## 待决事项

- 入口 IP/全局限流和过期会话定期清理；密码算法/参数、失败锁定、会话有效期与传递方式已由 ADR-011 定案并落地源码。
- 邮箱/手机号验证、账号找回/开通与认证事件保留周期。
- 监护关系激活的本人同意或验证机制。
- 授权检查与并发撤销之间的一致性策略、稳定错误码清单。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。

## RBAC 与对象授权（IDN-R14/15）

V5 的 app_role、app_permission、role_permission、user_role_assignment 描述功能权限和可撤销分配；同一用户可同时持有多个角色，功能权限取有效角色并集。权限目录不授予数据范围：应用用例仍须查询当前本人或 ACTIVE 监护关系，并由 device 公开契约校验设备当前归属。平台范围的跨患者运维能力未设计，MANAGER 不得隐式绕过。

用户与角色、角色与权限均为逻辑 ID 关联；服务端对分配、撤销、账号状态、权限变更逐次查询并协调并发。角色权限调整或分配/撤销必须校验操作者权限、角色/权限/账号存在且状态有效、默认 USER 权限不超出 MANAGER；数据库只负责本表唯一、非空和 CHECK。不得写入临时缓存的授权结论。V5 不给任何旧账号赋角色或创造首个管理员；可信开通与防自授流程未实现前保持拒绝。详细权限集合、引导和并发边界见 [方案](../../../../../../../../../docs/management-device-design.md)。

## 管理端登录上下文扩展（IDN-R16/17，ADR-017，待实现）

保持 ADR-011 的登录请求、Bearer 传递、12 小时绝对有效期、错误和原有响应字段。当前源码登录只返回 `accessToken`、`tokenType`、`expiresAt`、`actorId`，`/me` 只返回 `actorId`、`sessionId`、`displayName`；以下为向两个响应追加字段的目标，不是现有能力：

```json
{
  "actorId": "00000000-0000-4000-8000-000000000001",
  "displayName": "示例用户",
  "roles": [{ "code": "MANAGER", "displayName": "管理用户" }],
  "permissions": ["device.bind", "device.read"],
  "patients": [{ "patientId": "00000000-0000-4000-8000-000000000001", "displayName": "示例用户", "relationship": "SELF" }]
}
```

上述为两种响应共有的新增/共有上下文字段示例；登录响应还含现有 `accessToken`、`tokenType`、`expiresAt`，`/me` 还含现有 `sessionId`，`/me` 不返回令牌。字段均必填：`roles`、`permissions`、`patients` 在无结果时为空数组；`relationship` 为 `SELF` 或 `GUARDIAN`，同一 patientId 去重且本人优先标 `SELF`。仅返回展示必需的患者 ID、展示名和关系类型，不返回病情、处方或设备信息；示例数据均为合成数据。角色及权限只汇总未撤销分配、启用角色和启用权限；用药人仅为 ACTIVE 本人及当前 ACTIVE 监护关系指向的 ACTIVE 账号，列表不包含其他对象。结果按稳定标识排序，供界面展示，不是授权证明。

应用层通过 identity 模块内端口查询 V3 的账号/监护关系及 V5 的角色与权限，组合不可变 DTO，不跨模块读表。登录签发及上下文读取同一认证事务：任一步失败整体回滚，不向客户端返回部分成功或留下可用会话；原有失败计数需按 ADR-011 在认证失败时提交。`/me` 从已认证 principal 取 actorId/sessionId，再重新查询当前上下文；查询失败返回稳定 503，不以空列表伪装成功。成功响应 `Cache-Control: no-store`，不输出令牌、密码或完整授权列表到日志。

角色或监护关系可能在响应后改变，后续配对预检及确认各自验证当前 Bearer、当前 `device.bind` 和指定 patientId 的本人/ACTIVE 监护授权；确认事务还需按业务授权并发规则协调撤销。不得以登录快照、客户端选择或隐藏按钮作为授权。未来业务安全链须显式覆盖目标路由并传递可信 actor，不能仅复用目前只匹配 `/api/v1/auth/**` 的过滤器；未完成前默认拒绝。管理端入口规则见 [前端设计](../../../../../../../../../docs/frontend.md#管理端登录上下文与扫码门禁待实现)。

本扩展预期复用现有表，不在此决定 V7 的迁移演进，也不改写既有迁移；新配对协议和迁移调整独立设计。V5/V7 均只有迁移源码，无执行或验证证据。
