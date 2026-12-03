# 身份与监护授权：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已新增账号密码登录、失败锁定、会话签发/验证/撤销及 HTTP 安全适配源码；V3/V4 迁移和本轮代码均未在本地执行验证。注册/开通、改密、邮箱/手机号验证及对象/监护授权仍未实现。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [x] IDN-T08：实现策略注册表、PASSWORD 命令/校验、失败锁定、公共会话及 JDBC/HTTP/安全适配。
  - 负责：external、application、domain、infra、bootstrap.security；规格：IDN-R05 至 IDN-R13；验收：IDN-AC06、IDN-AC08 至 IDN-AC13。
  - 实现依据：external/AccountAuthentication.java、application/LoginStrategyRegistry.java、PasswordLoginStrategy.java、AccountAuthenticationService.java、infra/JdbcAuthenticationStore.java、AuthenticationConfiguration.java、web/AuthenticationController.java 和 bootstrap/security 下认证链/过滤器。
  - 注册/账号开通、改密、邮箱/手机号验证和对象授权仍由原任务追踪；本轮仅落地代码与测试源码，未执行格式化、构建、测试或迁移。

- [ ] IDN-T01：按 ADR-009 实现登录/会话，定案编码参数、限流/锁定、有效期与会话传递，并完成监护同意、撤销流程。
  - 负责：设计、external；规格：IDN-R01、IDN-R02、IDN-R03；验收：IDN-AC01、IDN-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] IDN-T02：定义公开授权、关系命令 DTO 与业务追溯字段，先实现本人和 ACTIVE 监护两条允许路径。
  - 负责：external、domain；规格：IDN-R01、IDN-R02、IDN-R03、IDN-R04；验收：IDN-AC01、IDN-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] IDN-T03：实现关系仓储、并发变更与业务来源字段；操作日志在提交后输出。
  - 负责：application、infra；规格：IDN-R03、IDN-R04；验收：IDN-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] IDN-T04：将授权检查接入所有调用模块及撤销后的查询、导出和工具调用。
  - 负责：application、调用方；规格：IDN-R01、IDN-R02、IDN-R04；验收：IDN-AC01、IDN-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [x] IDN-T05：通过 V3 新增账号状态/认证版本、登录标识、密码凭据、可撤销会话及查询索引，保留旧资料兼容性。
  - 负责：数据库迁移、infra；规格：IDN-R05 至 IDN-R08；验收：IDN-AC04/05、DB-AC03/04。
  - 完成依据：resources/db/migration/V3__identity_login_foundation.sql、DatabaseSmokeTest 测试源码、数据模型与 ADR-009；本轮未执行迁移或测试。
- [ ] IDN-T06：实现注册/开通、密码验证/失败锁定、签发/验证/撤销会话与改密后失效；邮箱/手机号验证和找回在流程定案后接入。
  - 负责：external、application、domain、infra、bootstrap.security；规格：IDN-R05 至 IDN-R08；验收：IDN-AC06。
  - 包括：并发改密/禁用与会话签发、旧认证版本拒绝；只有实际端点和行为完成后才勾选。
- [x] IDN-T07：移除数据库日志仓储与事务设计，通过 V4 安全移除历史空日志表。
  - 负责：数据库迁移、模块规格；规格：IDN-R04、SYS-R09；验收：DB-AC05、IDN-AC07。
  - 完成依据：V4 及 DatabaseSmokeTest 测试源码、ADR-010、独立目录日志配置；本轮未执行。业务操作日志输出尚未接入，不能将结构调整记为 IDN-AC07 已通过。

## medbox.identity.external

<a id="medbox-identity-external"></a>

负责包：[medbox.identity.external](external/design.md)。关联规格：[IDN 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-identity-external)。

- [ ] IDN-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] IDN-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] IDN-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] IDN-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.identity.internal

<a id="medbox-identity-internal"></a>

负责包：[medbox.identity.internal](internal/design.md)。关联规格：[IDN 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-identity-internal)。

- [ ] IDN-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] IDN-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] IDN-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] IDN-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.identity.internal.application

<a id="medbox-identity-internal-application"></a>

负责包：[medbox.identity.internal.application](internal/application/design.md)。关联规格：[IDN 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-identity-internal-application)。

- [ ] IDN-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] IDN-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.identity.internal.domain

<a id="medbox-identity-internal-domain"></a>

负责包：[medbox.identity.internal.domain](internal/domain/design.md)。关联规格：[IDN 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-identity-internal-domain)。

- [ ] IDN-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] IDN-internal-domain-T02：将 IDN 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] IDN-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infra。
- [ ] IDN-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.identity.internal.infra

<a id="medbox-identity-internal-infra"></a>

负责包：[medbox.identity.internal.infra](internal/infra/design.md)。关联规格：[IDN 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-identity-internal-infra)。

- [ ] IDN-internal-infra-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] IDN-internal-infra-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] IDN-internal-infra-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] IDN-internal-infra-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。

## RBAC 任务

- [x] 建立 RBAC 表、默认权限目录和角色权限映射的 V5 迁移源码；关联 IDN-R14/15、IDN-AC-RBAC01/04；迁移与测试未执行。
- [ ] 实现服务端角色管理、权限查询、逐对象授权、防自授及权限撤销并发控制；验证 IDN-AC-RBAC02/03。

## 管理端登录上下文与配对门禁任务（待实现）

- [ ] IDN-T09：定义并实现登录响应及 `/me` 的上下文 DTO、当前角色权限与本人/ACTIVE 监护对象查询；保留原字段、错误语义和认证事务，查询失败整体回滚登录签发。负责 external、internal.application、internal.infra、internal.infra.web；规格 IDN-R16，验收 IDN-AC14/15/17。
- [ ] IDN-T10：在管理端接入账号密码登录、会话恢复、选人、权限展示、退出与失效处理；关联 IDN-R16/17，验收 IDN-AC14/18/19；无角色及授权时保留明确的空状态。
- [ ] IDN-T11：业务安全链接入可信用户 Bearer；扫码配对预检和确认逐次校验会话、`device.bind` 与当前患者对象授权。负责 bootstrap.security、identity.external、device 应用服务；关联 IDN-R17，验收 IDN-AC16/18/19。设备出码、票据及迁移另项设计，不以本任务替代。
- [ ] 为 IDN-AC14 至 IDN-AC19 补充有意义的接口、授权撤销及管理端状态测试；准备推送/PR 时按规约执行必要检查，记录真实结果。
