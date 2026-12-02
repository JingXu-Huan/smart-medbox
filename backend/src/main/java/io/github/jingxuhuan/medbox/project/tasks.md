# 工程状态与协议元数据：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [ ] PRJ-T01：维护 ProjectInfo 字段与现有匿名 GET 契约。
  - 负责：external、infrastructure.web；规格：PRJ-R01、PRJ-R02、PRJ-R03；验收：PRJ-AC01、PRJ-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] PRJ-T02：工程阶段发生真实变化时，先更新本规格和实际能力说明，再调整响应。
  - 负责：application、设计；规格：PRJ-R01、PRJ-R04；验收：PRJ-AC01。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] PRJ-T03：推送时由 ModuleWiringTest 验证接口装配和 JSON 契约。
  - 负责：验收与测试；规格：PRJ-R01、PRJ-R02、PRJ-R03、PRJ-R04；验收：PRJ-AC01、PRJ-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.project.external

<a id="medbox-project-external"></a>

负责包：[medbox.project.external](external/design.md)。关联规格：[PRJ 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-project-external)。

- [ ] PRJ-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] PRJ-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] PRJ-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] PRJ-external-T04：发生契约变更时同步 ModuleWiringTest 和调用方。

## medbox.project.internal

<a id="medbox-project-internal"></a>

负责包：[medbox.project.internal](internal/design.md)。关联规格：[PRJ 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-project-internal)。

- [ ] PRJ-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] PRJ-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] PRJ-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] PRJ-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.project.internal.application

<a id="medbox-project-internal-application"></a>

负责包：[medbox.project.internal.application](internal/application/design.md)。关联规格：[PRJ 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-project-internal-application)。

- [ ] PRJ-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] PRJ-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。
- [ ] PRJ-internal-application-T03：保持现有只读语义与精确响应，阶段变化先修改规格。

## medbox.project.internal.domain

<a id="medbox-project-internal-domain"></a>

负责包：[medbox.project.internal.domain](internal/domain/design.md)。关联规格：[PRJ 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-project-internal-domain)。

- [ ] PRJ-internal-domain-T01：仅在出现独立的真实业务规则时补充领域模型，不为固定说明引入空实体或仓储。
- [ ] PRJ-internal-domain-T02：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.project.internal.infrastructure

<a id="medbox-project-internal-infrastructure"></a>

负责包：[medbox.project.internal.infrastructure](internal/infrastructure/design.md)。关联规格：[PRJ 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-project-internal-infrastructure)。

- [ ] PRJ-internal-infrastructure-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] PRJ-internal-infrastructure-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] PRJ-internal-infrastructure-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] PRJ-internal-infrastructure-T04：保持 Controller 仅调用 ProjectQuery，不增加数据库或 Broker 探测。

## medbox.project.internal.infrastructure.web

<a id="medbox-project-internal-infrastructure-web"></a>

负责包：[medbox.project.internal.infrastructure.web](internal/infrastructure/web/design.md)。关联规格：[PRJ 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-project-internal-infrastructure-web)。

- [ ] PRJ-internal-infrastructure-web-T01：维护匿名 GET、DTO 和真实工程状态的一致性。
- [ ] PRJ-internal-infrastructure-web-T02：改动字段或阶段前同步 project/external 及本规格。
- [ ] PRJ-internal-infrastructure-web-T03：保持所有业务判断和跨模块调用在用例层。
- [ ] PRJ-internal-infrastructure-web-T04：准备推送时由 ModuleWiringTest 回归装配和 JSON。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。
