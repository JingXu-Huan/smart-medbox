# 后端开发约束

同时遵守仓库根 AGENTS.md、docs/backend.md、docs/protocol/websocket-v1.md；原 MQTT 协议为历史设计。

- 后端 SDD 入口为 backend/README.md。开发前先读适用 AGENTS.md、仓库根 constitution.md、全局与祖先 constraints.md，再读所属模块 requirements.md、目标包 design.md、模块 tasks.md 和 acceptance.md。
- 行为变更先更新需求和验收，再同步设计、约束与任务后实现。业务模块维护 requirements.md、design.md、constraints.md、tasks.md、acceptance.md；子包维护局部 design.md、constraints.md，任务与验收集中到模块文档并按包追溯。未执行的验证不得标记通过。
- Java 21、Spring Boot、PostgreSQL；按业务模块分包。每个模块以 external 暴露契约、internal 封装实现，internal 下划分 application、domain、infra。infra 是各模块独立的基础设施包，技术适配按 web、mqtt、openai 等职责继续分包；端口保留在 application/domain，全局框架装配保留在 bootstrap。
- 跨模块只依赖对方 external 中的用例接口和显式 DTO，禁止访问对方 internal。Controller 位于所属功能的 internal.infra.web；全局框架装配位于 bootstrap。
- Controller 仅负责协议映射与输入校验；事务、权限和业务规则在应用服务执行。
- 鉴权覆盖每个对象、导出、查询和 Agent 工具。监护关系以服务端当前状态为准，不能相信前端提交的授权标记。
- 计划版本不可原地覆盖。持久化与下发采用事务 outbox；接收事件采用 inbox 唯一键，业务处理成功后才签发业务确认。
- 数据库迁移使用 Flyway。数量使用明确单位及定点数，时间使用 UTC Instant 与 timestamptz，计划另存 IANA 时区。
- 禁止创建物理外键（包括 SQL REFERENCES/FOREIGN KEY 和 ORM 自动建外键）；保留 ID 逻辑关联，关联对象存在性、归属、状态与删除/归档由应用服务及模块公开契约维护，并明确事务/并发一致性。
- AI 输出须经过结构校验和人工核对；提示词和模型输出均为不可信数据，不执行任意 SQL 或模型生成的代码。
- 日志不得包含处方全文、令牌或密钥。错误返回稳定错误码和 traceId，不泄漏堆栈。
- 所有诊断、请求、认证及操作日志通过日志框架写入独立日志目录，不入业务数据库、不建日志表、不设置 JDBC appender。成功操作日志在业务提交后输出，日志故障不回滚业务；业务自身必须保存操作归属与更正历史。
- 未实现的业务端点不得返回伪造成功；MQTT 鉴权骨架默认拒绝，完成绑定与凭据实现后才开放。
