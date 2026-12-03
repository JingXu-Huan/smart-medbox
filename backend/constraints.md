# 后端开发约束

## 适用范围与来源

适用于 backend 全部包。[仓库 AGENTS.md](../AGENTS.md)、[后端 AGENTS.md](AGENTS.md)及当前用户要求优先；本文件不能覆盖冻结协议或放宽授权。目标包还需阅读祖先及本包的 constraints.md。

本文件细化 [项目宪法](../constitution.md) 的 CONST-01 至 CONST-11；模块与包通过本文件继承原则，局部约束不得自行降低原则。需求和设计变更应标明相关 CONST 编号。

## 架构与业务约束

- Java 21、Spring Boot、PostgreSQL；模块化单体，跨模块只使用 external 的显式接口与 DTO。
- CONST-11：业务数据库访问统一通过 MyBatis-Plus Mapper，禁止业务及测试的数据访问直接使用 JDBC/JdbcTemplate；复杂 SQL 使用 Mapper 参数绑定并保持原事务和锁。
- external 表示代码调用契约，不等于匿名 HTTP API；Controller 位于 internal.infra.web。
- 领域不依赖框架、具体客户端或其他模块；基础设施实现应用/领域端口。
- SYS-R10 / ADR-012：各模块技术适配独立放在 internal.infra，application/domain 不反向依赖 infra；同包测试与适配器一并维护包名。全局框架装配仍归 bootstrap，不为本次包组织调整扩大公开可见性或跨模块访问。
- 时间使用 UTC Instant/timestamptz；计划保留 IANA 时区；数量使用 BigDecimal/numeric 和明确单位。
- 对象授权逐次核对，代办保留 actorId、patientId、source 与审计；敏感数据不进入日志或公开样例。
- AI 只产生候选字段，发布必须人工核对；开盖、取药确认和实际服药分开。
- 新增表与字段用后续 Flyway 迁移；不改已应用的 V1，也不把现有基础表等同已完成用例。
- 日志不入业务库：运行、请求、认证和操作日志统一写入独立日志目录；不创建日志表、日志仓储、JDBC appender 或借 outbox/inbox 储存日志。业务记录保留 actor/source 等字段，日志在事务结果确定后输出，不成为提交/回滚条件；遵守 SYS-R09 / ADR-010。
- 数据库只使用 ID 逻辑关联，禁止创建物理外键或 ORM 自动外键。本表主键、唯一性、非空和 CHECK 继续使用；跨表存在性、归属、授权、删除/归档和并发引用的一致性由应用服务经 external 契约落实。

## 开发过程约束

- 改行为前更新 requirements.md；涉及接口/模型/事务时同步 design.md，再拆解 tasks.md 并关联 acceptance.md。
- 未决事项只阻塞依赖它的任务，其余可独立推进；涉及协议扩展时先形成设计决策。
- 不把未来接口/表写成已实现，不把测试源码存在写成已通过。
- 仅在准备推送/PR 时集中格式化改动源文件，运行一次必要的轻量检查与测试；完整验证交给 CI。
- 新增模块建立五份文档；新增子包建立 design.md、constraints.md，并链接所属模块的需求、任务和验收。
- 同一项约束只在所属文档维护；子包通过链接继承，局部补充不得降低上级限制。

## 协议与验证依据

[MQTT 六主题协议](../docs/protocol/mqtt-v0.1.md) · [验收基线](../docs/acceptance.md) · [跨模块设计](design.md)
