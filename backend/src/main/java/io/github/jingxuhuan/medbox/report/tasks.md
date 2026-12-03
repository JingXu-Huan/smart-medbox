# 统一授权查询与报表：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

新增管理端今日与 7/30 日计划任务查询源码；确认链路未接入，完成率等指标明确未知，CSV 和真实依从性统计仍待实现。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] RPT-T01：与 event 统一分类、分母、待同步和更正生效口径。
  - 负责：domain、event.external；规格：RPT-R03、RPT-R04；验收：RPT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] RPT-T02：定义统一筛选、摘要、明细和导出 DTO。
  - 负责：external；规格：RPT-R01、RPT-R02、RPT-R04；验收：RPT-AC01、RPT-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] RPT-T03：实现授权过滤与批量跨模块聚合，接入页面和 Agent 同一路径。
  - 负责：application、infra；规格：RPT-R01、RPT-R02、RPT-R03；验收：RPT-AC01、RPT-AC02、RPT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] RPT-T04：实现 CSV 及一致性/撤销边界，按既定验收样本记录真实结果。
  - 负责：infra.web；规格：RPT-R01、RPT-R02、RPT-R04；验收：RPT-AC01、RPT-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.report.external

<a id="medbox-report-external"></a>

负责包：[medbox.report.external](external/design.md)。关联规格：[RPT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-report-external)。

- [ ] RPT-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] RPT-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] RPT-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] RPT-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.report.internal

<a id="medbox-report-internal"></a>

负责包：[medbox.report.internal](internal/design.md)。关联规格：[RPT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-report-internal)。

- [ ] RPT-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] RPT-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] RPT-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] RPT-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.report.internal.application

<a id="medbox-report-internal-application"></a>

负责包：[medbox.report.internal.application](internal/application/design.md)。关联规格：[RPT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-report-internal-application)。

- [ ] RPT-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] RPT-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.report.internal.domain

<a id="medbox-report-internal-domain"></a>

负责包：[medbox.report.internal.domain](internal/domain/design.md)。关联规格：[RPT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-report-internal-domain)。

- [ ] RPT-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] RPT-internal-domain-T02：将 RPT 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] RPT-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infra。
- [ ] RPT-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.report.internal.infra

<a id="medbox-report-internal-infra"></a>

负责包：[medbox.report.internal.infra](internal/infra/design.md)。关联规格：[RPT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-report-internal-infra)。

- [ ] RPT-internal-infra-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] RPT-internal-infra-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] RPT-internal-infra-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] RPT-internal-infra-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。


## 2026-12-03 管理端适配

- [x] RPT-M01-T：实现管理端公开契约、应用编排、持久化/HTTP 适配及边界测试源码；关联 RPT-M01-AC。运行验证单独记录。

实现依据：本模块 Management* 公开契约与应用服务、相关适配器及 相关迁移（库存仅提供明确不可用的查询，不新增台账）。测试源码已补，未格式化、未编译、未执行测试或迁移，未验证 WS 业务联调；详见仓库 docs/management-backend-api.md。
