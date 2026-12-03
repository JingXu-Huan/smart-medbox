# 设备绑定与通信：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已实现 DeviceProtocolQuery、六主题构造器和始终拒绝的 MQTT HTTP 回调；绑定、凭据、消息客户端与下发用例尚未实现。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] DEV-T01：保留当前主题与拒绝式入口，先实现绑定和凭据/ACL。
  - 负责：domain、application、infrastructure.web；规格：DEV-R01、DEV-R02、DEV-R04；验收：DEV-AC02、DEV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] DEV-T02：定义命令入队、绑定查询及设备状态公开 DTO。
  - 负责：external、application；规格：DEV-R01、DEV-R02、DEV-R03；验收：DEV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] DEV-T03：实现事务 outbox 工作器、过期处理与并发领取。
  - 负责：infrastructure.mqtt；规格：DEV-R03；验收：DEV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] DEV-T04：由 event 入账协调应用回执/在线状态更新，完成真实协议联调。
  - 负责：application、event.external；规格：DEV-R02、DEV-R03、DEV-R04；验收：DEV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.device.external

<a id="medbox-device-external"></a>

负责包：[medbox.device.external](external/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-external)。

- [ ] DEV-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] DEV-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] DEV-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] DEV-external-T04：补齐绑定、事务入队及状态 DTO 后再接入业务调用方。

## medbox.device.internal

<a id="medbox-device-internal"></a>

负责包：[medbox.device.internal](internal/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal)。

- [ ] DEV-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] DEV-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] DEV-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] DEV-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.device.internal.application

<a id="medbox-device-internal-application"></a>

负责包：[medbox.device.internal.application](internal/application/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-application)。

- [ ] DEV-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] DEV-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.device.internal.domain

<a id="medbox-device-internal-domain"></a>

负责包：[medbox.device.internal.domain](internal/domain/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-domain)。

- [ ] DEV-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] DEV-internal-domain-T02：将 DEV 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] DEV-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infrastructure。
- [ ] DEV-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.device.internal.infrastructure

<a id="medbox-device-internal-infrastructure"></a>

负责包：[medbox.device.internal.infrastructure](internal/infrastructure/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-infrastructure)。

- [ ] DEV-internal-infrastructure-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] DEV-internal-infrastructure-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] DEV-internal-infrastructure-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] DEV-internal-infrastructure-T04：保持回调默认拒绝，先完成绑定/凭据与 ACL 再开放；遵守六主题协议。

## medbox.device.internal.infrastructure.mqtt

<a id="medbox-device-internal-infrastructure-mqtt"></a>

负责包：[medbox.device.internal.infrastructure.mqtt](internal/infrastructure/mqtt/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-infrastructure-mqtt)。

- [ ] DEV-internal-infrastructure-mqtt-T01：保持六主题与输入校验，对外继续只暴露 DeviceProtocolQuery。
- [ ] DEV-internal-infrastructure-mqtt-T02：定义 CommandPublisher 等端口后实现 MQTT 客户端及 outbox 工作者。
- [ ] DEV-internal-infrastructure-mqtt-T03：明确重连、过期、发布后进程崩溃和重复发送的恢复流程。
- [ ] DEV-internal-infrastructure-mqtt-T04：协议变更先更新设计决策与协议、上下游 SDD，再改实现。

## medbox.device.internal.infrastructure.web

<a id="medbox-device-internal-infrastructure-web"></a>

负责包：[medbox.device.internal.infrastructure.web](internal/infrastructure/web/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-infrastructure-web)。

- [ ] DEV-internal-infrastructure-web-T01：保留当前双路径 deny 契约。
- [ ] DEV-internal-infrastructure-web-T02：定义凭据、绑定和 EMQX 请求 DTO/错误映射。
- [ ] DEV-internal-infrastructure-web-T03：完成应用用例、ACL 与撤销流程后接入 Controller。
- [ ] DEV-internal-infrastructure-web-T04：安全矩阵同步到 bootstrap.security，准备推送时执行必要回归。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。
