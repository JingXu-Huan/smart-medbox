# 设备绑定与通信：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已有设备配对、绑定、凭据及 WebSocket 握手源码；计划下发、业务入账和可靠消息链路尚未完整实现或验证。历史 MQTT 回调默认拒绝。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] DEV-T10：完成 DEV-R10 的当前指针与历史交叉校验、V8 成功回执的 V9 查询与取消兼容；负责 application、infra、infra.web；验收 DEV-AC10。应用层、MyBatis 仓储及针对性测试源码已修改；检查、测试及真实 PostgreSQL 并发验证均未执行。

- [ ] DEV-T01：保留当前主题与拒绝式入口，先实现绑定和凭据/ACL。
  - 负责：domain、application、infra.web；规格：DEV-R01、DEV-R02、DEV-R04；验收：DEV-AC02、DEV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] DEV-T02：定义命令入队、绑定查询及设备状态公开 DTO。
  - 负责：external、application；规格：DEV-R01、DEV-R02、DEV-R03；验收：DEV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] DEV-T03：实现事务 outbox 工作器、过期处理与并发领取。
  - 负责：infra.mqtt；规格：DEV-R03；验收：DEV-AC03。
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
- [ ] DEV-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infra。
- [ ] DEV-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.device.internal.infra

<a id="medbox-device-internal-infra"></a>

负责包：[medbox.device.internal.infra](internal/infra/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-infra)。

- [ ] DEV-internal-infra-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] DEV-internal-infra-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] DEV-internal-infra-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] DEV-internal-infra-T04：保持回调默认拒绝，先完成绑定/凭据与 ACL 再开放；遵守六主题协议。

## medbox.device.internal.infra.mqtt

<a id="medbox-device-internal-infra-mqtt"></a>

负责包：[medbox.device.internal.infra.mqtt](internal/infra/mqtt/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-infra-mqtt)。

- [ ] DEV-internal-infra-mqtt-T01：保持六主题与输入校验，对外继续只暴露 DeviceProtocolQuery。
- [ ] DEV-internal-infra-mqtt-T02：定义 CommandPublisher 等端口后实现 MQTT 客户端及 outbox 工作者。
- [ ] DEV-internal-infra-mqtt-T03：明确重连、过期、发布后进程崩溃和重复发送的恢复流程。
- [ ] DEV-internal-infra-mqtt-T04：协议变更先更新设计决策与协议、上下游 SDD，再改实现。

## medbox.device.internal.infra.web

<a id="medbox-device-internal-infra-web"></a>

负责包：[medbox.device.internal.infra.web](internal/infra/web/design.md)。关联规格：[DEV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-device-internal-infra-web)。

- [ ] DEV-internal-infra-web-T01：保留当前双路径 deny 契约。
- [ ] DEV-internal-infra-web-T02：定义凭据、绑定和 EMQX 请求 DTO/错误映射。
- [ ] DEV-internal-infra-web-T03：完成应用用例、ACL 与撤销流程后接入 Controller。
- [ ] DEV-internal-infra-web-T04：安全矩阵同步到 bootstrap.security，准备推送时执行必要回归。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。

## 绑定历史与数据来源任务

- [x] V5 增加绑定历史结构及同设备/同用药人当前绑定唯一性约束；关联 DEV-R05、DEV-AC-BIND01/03；迁移未执行。
- [ ] 明确旧指针对账及可信操作者来源，实现绑定、换绑、解绑与凭据撤销的并发事务，验证 DEV-AC-BIND02。
- [ ] 等待独立的虚拟设备数据与接口设计；替换旧本地初值和跨标签页同步，再验证 DEV-AC-BIND04。

## WebSocket 发件箱结构

- [x] DEV-WS-OUT-T01：追加 V6，允许不带 topic 的 WebSocket 消息并保留历史 MQTT 行，约束消息类型/信封一致及命令过期时间；关联 DEV-R07、DEV-AC-WS-OUT01/02。迁移和测试未执行。
- [ ] DEV-WS-OUT-T02：实现按设备鉴权的 WS 发件工作器、重试与重连对账，过滤历史行；单独处理 PLAN_ACK，不将发送成功视作设备已应用；验证 DEV-AC-WS-OUT03。

## 设备 JWT 和可靠回执

- [ ] DEV-WS-T11：设备计划验证、持久化、激活成功后才发 APPLIED；回执本身加入持久队列等待服务端 ACK。关联 DEV-R08、DEV-AC-WS08。
- [ ] DEV-WS-T12：所有业务上行以 IndexedDB 可靠入队/重传；存储失败不得发送成功状态；模拟回执不得确认或删除真实业务队列。关联 DEV-AC-WS10。
- [ ] DEV-WS-T13：定案并实现 3 天设备 JWT 签发、握手、在线续期和绑定撤销；按用户选定的断线重放方式处理连接 ID/序号。关联 DEV-AC-WS09。

## 已定案的设备授权结构

- [x] DEV-WS-T14：历史首帧认证设计已被设备出码、一次性 ws-ticket 握手和 HTTPS 续期取代；关联 DEV-R09。
- [x] DEV-WS-T15：追加设备授权会话及单次配对码摘要的 V7 迁移源码；迁移未执行、不自动开通设备。
- [ ] DEV-WS-T16：按 DEV-AC-WS11–14 验证配对、设备 JWT、一次性票据握手、HTTPS 续期和撤销；已有源码，凭据不得进入日志或业务 outbox，联调未执行。

## 2026-12-03 管理端适配

- [x] DEV-M01-T：实现管理端公开契约、应用编排、持久化/HTTP 适配及边界测试源码；关联 DEV-M01-AC。运行验证单独记录。

实现依据：本模块 Management* 公开契约与应用服务、相关适配器及 V10（库存仅提供明确不可用的查询，不新增台账）。测试源码已补，未格式化、未编译、未执行测试或迁移，未验证 WS 业务联调；详见仓库 docs/management-backend-api.md。


## MyBatis-Plus 持久化约束（CONST-11）

- [x] CONST-11-T：将管理端仓储从 JdbcTemplate 迁移到 MyBatis-Plus Mapper，保留原 SQL 语义；测试和迁移验证另记。

实现源码已切换至 MyBatis-Plus Mapper；行锁与 PostgreSQL 专用语句通过参数化 Mapper 保留。未执行测试、数据库迁移或格式化。
