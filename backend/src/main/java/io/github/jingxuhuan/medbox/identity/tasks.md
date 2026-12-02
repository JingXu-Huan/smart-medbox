# 身份与监护授权：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

当前 Java 仍为分层占位；V3 已补账号状态、登录标识、密码凭据和会话的迁移源码，尚未执行迁移。登录和授权用例尚未实现。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] IDN-T01：按 ADR-009 实现登录/会话，定案编码参数、限流/锁定、有效期与会话传递，并完成监护同意、撤销流程。
  - 负责：设计、external；规格：IDN-R01、IDN-R02、IDN-R03；验收：IDN-AC01、IDN-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] IDN-T02：定义公开授权、关系命令与审计 DTO，先实现本人和 ACTIVE 监护两条允许路径。
  - 负责：external、domain；规格：IDN-R01、IDN-R02、IDN-R03、IDN-R04；验收：IDN-AC01、IDN-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] IDN-T03：实现仓储、并发关系变更和带事务的审计。
  - 负责：application、infrastructure；规格：IDN-R03、IDN-R04；验收：IDN-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] IDN-T04：将授权检查接入所有调用模块及撤销后的查询、导出和工具调用。
  - 负责：application、调用方；规格：IDN-R01、IDN-R02、IDN-R04；验收：IDN-AC01、IDN-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [x] IDN-T05：通过 V3 新增账号状态/认证版本、登录标识、密码凭据、可撤销会话及查询索引，保留旧资料兼容性。
  - 负责：数据库迁移、infrastructure；规格：IDN-R05 至 IDN-R08；验收：IDN-AC04/05、DB-AC03/04。
  - 完成依据：resources/db/migration/V3__identity_login_foundation.sql、DatabaseSmokeTest 测试源码、数据模型与 ADR-009；本轮未执行迁移或测试。
- [ ] IDN-T06：实现注册/开通、密码验证/失败锁定、签发/验证/撤销会话与改密后失效；邮箱/手机号验证和找回在流程定案后接入。
  - 负责：external、application、domain、infrastructure、bootstrap.security；规格：IDN-R05 至 IDN-R08；验收：IDN-AC06。
  - 包括：并发改密/禁用与会话签发、旧认证版本拒绝；只有实际端点和行为完成后才勾选。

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
- [ ] IDN-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infrastructure。
- [ ] IDN-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.identity.internal.infrastructure

<a id="medbox-identity-internal-infrastructure"></a>

负责包：[medbox.identity.internal.infrastructure](internal/infrastructure/design.md)。关联规格：[IDN 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-identity-internal-infrastructure)。

- [ ] IDN-internal-infrastructure-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] IDN-internal-infrastructure-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] IDN-internal-infrastructure-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] IDN-internal-infrastructure-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。
