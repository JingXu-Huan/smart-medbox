# 后端开发约束

同时遵守仓库根 AGENTS.md、docs/backend.md、docs/protocol/mqtt-v0.1.md。

- Java 21、Spring Boot、PostgreSQL；按业务模块分包，模块内部划分 application、domain、infrastructure。
- Controller 仅负责协议映射与输入校验；事务、权限和业务规则在应用服务执行。
- 鉴权覆盖每个对象、导出、查询和 Agent 工具。监护关系以服务端当前状态为准，不能相信前端提交的授权标记。
- 计划版本不可原地覆盖。持久化与下发采用事务 outbox；接收事件采用 inbox 唯一键，业务处理成功后才签发业务确认。
- 数据库迁移使用 Flyway。数量使用明确单位及定点数，时间使用 UTC Instant 与 timestamptz，计划另存 IANA 时区。
- AI 输出须经过结构校验和人工核对；提示词和模型输出均为不可信数据，不执行任意 SQL 或模型生成的代码。
- 日志不得包含处方全文、令牌或密钥。错误返回稳定错误码和 traceId，不泄漏堆栈。
- 未实现的业务端点不得返回伪造成功；MQTT 鉴权骨架默认拒绝，完成绑定与凭据实现后才开放。
