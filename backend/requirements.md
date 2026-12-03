# 后端需求规格

## 范围与现状

面向用药人与当前有效授权监护人，提供处方核对、计划下发、事件记录、库存和报表，并以受限模型辅助候选提取与查询。当前业务尚为骨架，已有工程只读入口、主题元数据、拒绝式回调和本地文本候选提取 AgentLoop 源码；详细状态以模块源码与需求文档为准。

## 通用行为需求

- SYS-R01：每次访问对象都使用服务端可信身份和当前授权；撤销后的查询、导出、工具与通知均重新核验。
- SYS-R02：处方候选必须经过人工核对才能发布；计划版本与快照可追溯。
- SYS-R03：稳定消息 ID、任务业务键和原子入账防止重复业务效果；不能把 PUBACK 当作已应用/已入账。
- SYS-R04：开盖、取药确认、实际服药分别表达；离线、故障、待同步不直接认定漏药。
- SYS-R05：页面、CSV 和 Agent 使用相同授权查询和统计口径，保留更正历史。
- SYS-R06：未实现能力不返回伪造成功；模型或外部 IO 失败有明确失败与人工路径。
- SYS-R07：迁移完成后的业务 schema 无物理外键，关联保留 ID 字段。未来写入/删除用例负责关联存在性、归属和并发一致性，主键、唯一性及字段校验继续生效；关联 CONST-10。
- SYS-R08：账号资料、登录标识、密码凭据与会话分别建模。保留既有用户 ID，不补造登录名、默认密码或会话；禁用/归档、会话撤销和凭据变更必须有可扩展的数据依据。已有数据库结构与用户名密码/会话实现源码，注册、渠道验证和账号安全变更仍待后续用例；关联 CONST-01、CONST-04、CONST-06、CONST-07、CONST-10。
- SYS-R09：运行、请求、认证及操作审计日志通过日志框架写入独立输出目录，以 JSON 文件保存并按日期/大小轮转；默认本地目录为项目 logs/backend，可通过 MEDBOX_LOG_DIR 指定，容器使用独立持久化日志卷。控制台保留日志副本；不写业务数据库、不建日志表、不配置 JDBC appender。业务记录自身保留 actorId、patientId、source 等追溯字段；日志不参与业务数据库事务，成功日志在提交后输出，失败日志明确结果，日志故障不回滚已提交业务。关联 CONST-04、CONST-06、CONST-07 / ADR-010。

- SYS-R10：各功能模块在 `internal.infra` 内封装所属模块的持久化、HTTP、消息和外部客户端适配，与 `internal.application`、`internal.domain` 同级。端口仍由应用/领域定义，跨模块仅依赖 `external`；全局安全装配仍归 `bootstrap.security`。主源码、同包测试、文档路径与锚点统一使用该包名；本轮只调整组织结构，不变更业务行为、HTTP/MQTT 协议或数据库迁移。关联 CONST-01、CONST-02、CONST-09 / ADR-012。

## medbox 的局部需求

- BOOT-R01：启动入口不编排处方、设备、库存或模型业务。
- BOOT-R02：同进程模块通过 external 契约协作；不得按全局 controller/service/repository 堆放代码。
- BOOT-R03：local profile 是无数据库骨架配置；启动成功不代表业务准备完成。
- BOOT-R04：公开项目元数据、健康探针与 Broker 回调具有各自语义，不能相互替代。

## medbox.bootstrap 的局部需求

- CFG-R01：框架装配不能直接读取处方/患者等业务表或绕过应用层授权。
- CFG-R02：默认拒绝未明确开放的 HTTP 请求；Broker HTTP 可达不等于 Broker 认证允许。
- CFG-R03：配置取自资源文件及环境变量，不将密钥、真实健康数据写入源码或日志。

## medbox.bootstrap.security 的局部需求

- SEC-R01：变更白名单逐条定义方法和路径，不用宽泛通配放开业务。
- SEC-R02：默认链仅两个 MQTT 回调忽略 CSRF，local 文本提取维持精确例外；ADR-011 的独立 STATELESS Bearer 认证链关闭 CSRF，不接受 cookie/HttpSession/Basic/form 身份，其他请求保持原配置。
- SEC-R03：身份/监护授权在 identity 和应用用例中落实，安全过滤器不能替代对象鉴权。
- SEC-R04：日志、错误响应和健康信息不泄漏令牌、密钥或堆栈。
- SEC-R05：非 local 环境开放精确的密码登录、当前会话和退出路径，可信身份由 identity.external 验证；未知路径继续拒绝，认证错误有稳定 code/traceId，不能以认证替代对象授权。见 IDN-R09 至 IDN-R13 / ADR-011。

## 追溯

[产品定义](../PRODUCT.md) · [业务验收基线](../docs/acceptance.md) · [需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)
