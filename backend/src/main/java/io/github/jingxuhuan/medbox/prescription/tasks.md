# 处方核对与计划版本：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已定义候选 DTO 与语义校验；新增 ManagementPlans 管理端方案、不可变修订、计划任务和事务 outbox 发布源码。正式处方来源/审批流、设备分发及回执入账仍未完成；本轮未执行验证。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] RX-T01：细化处方来源、候选字段、人工核对与状态转换契约。
  - 负责：external、domain；规格：RX-R01、RX-R02；验收：RX-AC01。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] RX-T02：建立任务和核对记录迁移，实现不可变快照与并发版本分配。
  - 负责：domain、infra；规格：RX-R02、RX-R03、RX-R04；验收：RX-AC02、RX-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] RX-T03：实现人工核对、审批与发布用例，接入 identity 与 device 对外接口。
  - 负责：application；规格：RX-R01、RX-R02、RX-R03；验收：RX-AC01、RX-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] RX-T04：实现发布/暂停事务入队，并补充状态冲突与回滚场景。
  - 负责：application、device.external；规格：RX-R04；验收：RX-AC02、RX-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.prescription.external

<a id="medbox-prescription-external"></a>

负责包：[medbox.prescription.external](external/design.md)。关联规格：[RX 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-prescription-external)。

- [ ] RX-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] RX-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] RX-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] RX-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.prescription.internal

<a id="medbox-prescription-internal"></a>

负责包：[medbox.prescription.internal](internal/design.md)。关联规格：[RX 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-prescription-internal)。

- [ ] RX-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] RX-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] RX-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] RX-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.prescription.internal.application

<a id="medbox-prescription-internal-application"></a>

负责包：[medbox.prescription.internal.application](internal/application/design.md)。关联规格：[RX 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-prescription-internal-application)。

- [ ] RX-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] RX-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.prescription.internal.domain

<a id="medbox-prescription-internal-domain"></a>

负责包：[medbox.prescription.internal.domain](internal/domain/design.md)。关联规格：[RX 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-prescription-internal-domain)。

- [ ] RX-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] RX-internal-domain-T02：将 RX 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] RX-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infra。
- [ ] RX-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.prescription.internal.infra

<a id="medbox-prescription-internal-infra"></a>

负责包：[medbox.prescription.internal.infra](internal/infra/design.md)。关联规格：[RX 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-prescription-internal-infra)。

- [ ] RX-internal-infra-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] RX-internal-infra-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] RX-internal-infra-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] RX-internal-infra-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。

## 候选提取契约

- [x] RX-T05：定义 MedicationPlanCandidate、CandidatePlanValidator 和 CandidateValidation，应用服务委托 CandidatePlanPolicy 进行语义校验；关联 RX-R05、RX-AC04。
- [ ] RX-T06：接入正式处方来源、人工核对和候选持久化；本轮不写入 plan_version。

实现源码已落地，CandidatePlanPolicyTest 已补充但未执行。

## 设备纪元计划版本

- [ ] RX-T-DEVICE-VERSION：按设备+绑定纪元加锁分配递增版本，连接发布事务与 outbox；设备端持久化高水位并幂等处理重复命令。关联 RX-R-DEVICE-VERSION 和 RX-AC-DEVICE-VERSION01–03。


## 2026-12-03 管理端适配

- [x] RX-M01-T：实现管理端公开契约、应用编排、持久化/HTTP 适配及边界测试源码；关联 RX-M01-AC。运行验证单独记录。

实现依据：本模块 Management* 公开契约与应用服务、相关适配器及 V10（库存仅提供明确不可用的查询，不新增台账）。测试源码已补，未格式化、未编译、未执行测试或迁移，未验证 WS 业务联调；详见仓库 docs/management-backend-api.md。


## MyBatis-Plus 持久化约束（CONST-11）

- [x] CONST-11-T：将管理端仓储从 JdbcTemplate 迁移到 MyBatis-Plus Mapper，保留原 SQL 语义；测试和迁移验证另记。

实现源码已切换至 MyBatis-Plus Mapper；行锁与 PostgreSQL 专用语句通过参数化 Mapper 保留。未执行测试、数据库迁移或格式化。

- [x] RX-M01-T-CI：修复 `prescription.internal.infra.ManagementBackendIntegrationTest` 的入队故障注入，保留生产事务代理与回滚断言；关联 RX-M01-AC，运行证据以 CI 为准。
