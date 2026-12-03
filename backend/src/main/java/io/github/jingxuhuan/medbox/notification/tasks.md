# 通知投递：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

当前仅有分层占位；尚无通知渠道、通知任务或 notification_delivery 迁移。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] NTF-T01：确定首个通知渠道、接收人模型和最小消息模板。
  - 负责：设计、external；规格：NTF-R02、NTF-R04；验收：NTF-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] NTF-T02：定义通知登记、投递状态、幂等键与表结构。
  - 负责：domain、infrastructure；规格：NTF-R01、NTF-R03；验收：NTF-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] NTF-T03：实现提交后领取、授权复核和渠道适配。
  - 负责：application、infrastructure；规格：NTF-R02、NTF-R03；验收：NTF-AC01、NTF-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] NTF-T04：实现受限重试、未知结果对账与投递查询。
  - 负责：application、infrastructure；规格：NTF-R01、NTF-R02、NTF-R03；验收：NTF-AC02、NTF-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.notification.external

<a id="medbox-notification-external"></a>

负责包：[medbox.notification.external](external/design.md)。关联规格：[NTF 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-notification-external)。

- [ ] NTF-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] NTF-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] NTF-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] NTF-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.notification.internal

<a id="medbox-notification-internal"></a>

负责包：[medbox.notification.internal](internal/design.md)。关联规格：[NTF 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-notification-internal)。

- [ ] NTF-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] NTF-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] NTF-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] NTF-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.notification.internal.application

<a id="medbox-notification-internal-application"></a>

负责包：[medbox.notification.internal.application](internal/application/design.md)。关联规格：[NTF 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-notification-internal-application)。

- [ ] NTF-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] NTF-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.notification.internal.domain

<a id="medbox-notification-internal-domain"></a>

负责包：[medbox.notification.internal.domain](internal/domain/design.md)。关联规格：[NTF 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-notification-internal-domain)。

- [ ] NTF-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] NTF-internal-domain-T02：将 NTF 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] NTF-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infrastructure。
- [ ] NTF-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.notification.internal.infrastructure

<a id="medbox-notification-internal-infrastructure"></a>

负责包：[medbox.notification.internal.infrastructure](internal/infrastructure/design.md)。关联规格：[NTF 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-notification-internal-infrastructure)。

- [ ] NTF-internal-infrastructure-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] NTF-internal-infrastructure-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] NTF-internal-infrastructure-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] NTF-internal-infrastructure-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。
