# 事件入账与任务结果：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

新增管理端关注事项查询及追加处置源码；设备事件生产/入账、取药确认及更正链仍未实现，查询明确标识数据链路不可用。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] EVT-T01：确定入账确认通道前保留事件，不把 PUBACK 当删除依据。
  - 负责：设计、infra；规格：EVT-R05；验收：EVT-AC01、EVT-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] EVT-T02：定义规范化信封、任务结果、确认与修订 DTO，以及稳定错误语义。
  - 负责：external、domain；规格：EVT-R01、EVT-R03、EVT-R04；验收：EVT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] EVT-T03：补齐确认/投影/告警迁移和消息、任务两级幂等。
  - 负责：domain、infra；规格：EVT-R02、EVT-R04；验收：EVT-AC01、EVT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] EVT-T04：实现同事务库存协调、历史归属与更正重算，再实现异常判定和通知登记。
  - 负责：application、inventory.external、notification.external；规格：EVT-R03、EVT-R04、EVT-R05；验收：EVT-AC01、EVT-AC02、EVT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.event.external

<a id="medbox-event-external"></a>

负责包：[medbox.event.external](external/design.md)。关联规格：[EVT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-event-external)。

- [ ] EVT-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] EVT-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] EVT-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] EVT-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.event.internal

<a id="medbox-event-internal"></a>

负责包：[medbox.event.internal](internal/design.md)。关联规格：[EVT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-event-internal)。

- [ ] EVT-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] EVT-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] EVT-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] EVT-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.event.internal.application

<a id="medbox-event-internal-application"></a>

负责包：[medbox.event.internal.application](internal/application/design.md)。关联规格：[EVT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-event-internal-application)。

- [ ] EVT-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] EVT-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.event.internal.domain

<a id="medbox-event-internal-domain"></a>

负责包：[medbox.event.internal.domain](internal/domain/design.md)。关联规格：[EVT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-event-internal-domain)。

- [ ] EVT-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] EVT-internal-domain-T02：将 EVT 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] EVT-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infra。
- [ ] EVT-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.event.internal.infra

<a id="medbox-event-internal-infra"></a>

负责包：[medbox.event.internal.infra](internal/infra/design.md)。关联规格：[EVT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-event-internal-infra)。

- [ ] EVT-internal-infra-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] EVT-internal-infra-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] EVT-internal-infra-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] EVT-internal-infra-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。


## 2026-12-03 管理端适配

- [x] EVT-M01-T：实现管理端公开契约、应用编排、持久化/HTTP 适配及边界测试源码；关联 EVT-M01-AC。运行验证单独记录。

实现依据：本模块 Management* 公开契约与应用服务、相关适配器及 V11（库存仅提供明确不可用的查询，不新增台账）。测试源码已补，未格式化、未编译、未执行测试或迁移，未验证 WS 业务联调；详见仓库 docs/management-backend-api.md。


## MyBatis-Plus 持久化约束（CONST-11）

- [x] CONST-11-T：将管理端仓储从 JdbcTemplate 迁移到 MyBatis-Plus Mapper，保留原 SQL 语义；测试和迁移验证另记。

实现源码已切换至 MyBatis-Plus Mapper；行锁与 PostgreSQL 专用语句通过参数化 Mapper 保留。未执行测试、数据库迁移或格式化。


## 取药演示后续适配

- [ ] 按 WebSocket v1 和 MyBatis-Plus 重建并验证隔离的模拟取药闭环；先细化 inbox、设备确认、持久化与测试环境，禁止沿用 MQTT 业务确认语义。当前仅保留需求。
