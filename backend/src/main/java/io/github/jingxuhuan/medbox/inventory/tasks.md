# 库存与领用台账：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已增加管理端六仓可用状态查询，无读数时明确返回 UNKNOWN/null；库存台账、领用和真实遥测仍未实现。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] INV-T01：明确库存对象、单位精度、负数/不足处理和装药映射。
  - 负责：domain、设计；规格：INV-R02、INV-R04；验收：INV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] INV-T02：定义领用、补货、盘点和余额查询契约。
  - 负责：external；规格：INV-R01、INV-R02、INV-R03；验收：INV-AC01、INV-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] INV-T03：建立追加台账、确认幂等与并发余额约束。
  - 负责：domain、infra；规格：INV-R02、INV-R03、INV-R04；验收：INV-AC02、INV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] INV-T04：接入 event 同事务领用及更正，再为 report 提供查询。
  - 负责：application、event.external；规格：INV-R01、INV-R03、INV-R04；验收：INV-AC02、INV-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.inventory.external

<a id="medbox-inventory-external"></a>

负责包：[medbox.inventory.external](external/design.md)。关联规格：[INV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-inventory-external)。

- [ ] INV-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] INV-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] INV-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] INV-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.inventory.internal

<a id="medbox-inventory-internal"></a>

负责包：[medbox.inventory.internal](internal/design.md)。关联规格：[INV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-inventory-internal)。

- [ ] INV-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] INV-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] INV-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] INV-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.inventory.internal.application

<a id="medbox-inventory-internal-application"></a>

负责包：[medbox.inventory.internal.application](internal/application/design.md)。关联规格：[INV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-inventory-internal-application)。

- [ ] INV-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] INV-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.inventory.internal.domain

<a id="medbox-inventory-internal-domain"></a>

负责包：[medbox.inventory.internal.domain](internal/domain/design.md)。关联规格：[INV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-inventory-internal-domain)。

- [ ] INV-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] INV-internal-domain-T02：将 INV 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] INV-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infra。
- [ ] INV-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.inventory.internal.infra

<a id="medbox-inventory-internal-infra"></a>

负责包：[medbox.inventory.internal.infra](internal/infra/design.md)。关联规格：[INV 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-inventory-internal-infra)。

- [ ] INV-internal-infra-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] INV-internal-infra-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] INV-internal-infra-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] INV-internal-infra-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。


## 2026-12-03 管理端适配

- [x] INV-M01-T：实现管理端公开契约、应用编排、持久化/HTTP 适配及边界测试源码；关联 INV-M01-AC。运行验证单独记录。

实现依据：本模块 Management* 公开契约与应用服务、相关适配器及 相关迁移（库存仅提供明确不可用的查询，不新增台账）。测试源码已补，未格式化、未编译、未执行测试或迁移，未验证 WS 业务联调；详见仓库 docs/management-backend-api.md。
