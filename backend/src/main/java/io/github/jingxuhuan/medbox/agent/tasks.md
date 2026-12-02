# 受控模型与工具编排：开发任务

## 执行规则与当前状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已实现本地文本候选提取 AgentLoop、OpenAI 兼容客户端、候选工具与校验；正式身份授权、处方来源查询、候选持久化和报表工具仍待实现。

按设计依赖推进，未决项只阻塞与它相关的任务。以下是待实施或持续维护的任务；代码已有不等于已完成验证。

## 模块任务与追溯

- [x] AGT-T05：实现外部候选提取契约、轮次/时间预算与 AgentLoop；关联 AGT-R05/R06、AGT-AC04 至 AC08。
- [x] AGT-T06：实现可配置 Chat Completions、严格工具参数解析与本地入口；关联 AGT-R05/R07、AGT-AC08/AC09。
- [x] AGT-T07：补充无供应商依赖的循环、校验、HTTP 适配与入口测试源码；实际执行留待推送阶段。

- [ ] AGT-T01：配置实际供应商并确定正式来源数据的脱敏/保留策略；本地候选 schema 与预算已经定义。
  - 负责：设计、domain；规格：AGT-R01、AGT-R02、AGT-R04；验收：AGT-AC01、AGT-AC02。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] AGT-T02：扩展正式来源/授权查询工具契约，完成逐次权限校验与审计；当前只开放候选提交工具。
  - 负责：external、application；规格：AGT-R02、AGT-R03；验收：AGT-AC02、AGT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] AGT-T03：接入正式来源和授权查询，完成实际供应商兼容性联调；当前 HTTP 适配源码已经落地。
  - 负责：infrastructure、application；规格：AGT-R02、AGT-R03、AGT-R04；验收：AGT-AC02、AGT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。
- [ ] AGT-T04：用合成处方、注入文本和撤销场景记录真实验收证据。
  - 负责：验收与测试；规格：AGT-R01、AGT-R02、AGT-R03；验收：AGT-AC01、AGT-AC02、AGT-AC03。
  - 完成依据：实际修改路径与行为说明；验证状态另记。

## medbox.agent.external

<a id="medbox-agent-external"></a>

负责包：[medbox.agent.external](external/design.md)。关联规格：[AGT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-agent-external)。

- [ ] AGT-external-T01：将本模块选定用例细化为方法签名、请求/响应 DTO 与错误语义。
- [ ] AGT-external-T02：对照模块规格定义允许、拒绝、重复及依赖失败的调用结果。
- [ ] AGT-external-T03：检查公开类型不引用 internal，字段与调用者权限范围匹配。
- [ ] AGT-external-T04：在应用层实现契约并接入真实能力后，更新“已实现”状态。

## medbox.agent.internal

<a id="medbox-agent-internal"></a>

负责包：[medbox.agent.internal](internal/design.md)。关联规格：[AGT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-agent-internal)。

- [ ] AGT-internal-T01：从模块任务中选择一个完整用例，先细化 external 和领域不变量。
- [ ] AGT-internal-T02：应用层确定授权、幂等、并发与事务边界，再接入仓储/IO。
- [ ] AGT-internal-T03：依赖通过构造器和端口注入；实现类默认包可见。
- [ ] AGT-internal-T04：只在真实需求出现时公开跨内部子包类型，不将实现提升到模块根包。

## medbox.agent.internal.application

<a id="medbox-agent-internal-application"></a>

负责包：[medbox.agent.internal.application](internal/application/design.md)。关联规格：[AGT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-agent-internal-application)。

- [ ] AGT-internal-application-T01：将授权拒绝、重复请求、并发冲突和外部失败映射成可观察结果。
- [ ] AGT-internal-application-T02：数据库事务中只做必要读写；外部网络调用与长任务按模块设计放在提交后或短事务之外。

## medbox.agent.internal.domain

<a id="medbox-agent-internal-domain"></a>

负责包：[medbox.agent.internal.domain](internal/domain/design.md)。关联规格：[AGT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-agent-internal-domain)。

- [ ] AGT-internal-domain-T01：定义上述用例真正需要的聚合、值对象与构造约束。
- [ ] AGT-internal-domain-T02：将 AGT 规则落实到创建、状态转换和更正方法，防止绕过。
- [ ] AGT-internal-domain-T03：仅为领域需要的数据访问定义端口，实现在 infrastructure。
- [ ] AGT-internal-domain-T04：设计边界条件验证，准备推送时按仓库规约执行必要测试。

## medbox.agent.internal.infrastructure

<a id="medbox-agent-internal-infrastructure"></a>

负责包：[medbox.agent.internal.infrastructure](internal/infrastructure/design.md)。关联规格：[AGT 需求](requirements.md)；验收：[本包验收](acceptance.md#medbox-agent-internal-infrastructure)。

- [ ] AGT-internal-infrastructure-T01：对照端口列出真实数据/外部客户端需求，细化 schema、索引与失败转换。
- [ ] AGT-internal-infrastructure-T02：接入应用层既定事务，验证唯一约束和并发失败不会产生部分业务写入。
- [ ] AGT-internal-infrastructure-T03：设置外部 IO 超时、重试和资源上限；重试沿用稳定业务标识。
- [ ] AGT-internal-infrastructure-T04：有真实实现后补充相应 HTTP/消息/客户端子包的 SDD 与必要适配测试。

## 完成与验证记录

每条任务完成后记录实现路径、关联规格/验收编号及实际验证结果。只有准备推送/PR 时集中执行必要检查；未运行测试保持“未执行”。

## 本轮实现依据

[AgentLoop](internal/application/AgentLoop.java) · [模型适配](internal/infrastructure/openai/OpenAiCompatibleModelClient.java) · [本地入口](internal/infrastructure/web/LocalExtractionController.java)。测试源码包括 AgentLoopTest、JsonCandidateCodecTest、OpenAiCompatibleModelClientTest、CandidatePlanPolicyTest、LocalAgentSecurityTest 和 ModuleWiringTest；本轮均未执行，未调用真实供应商。
