# 认证 HTTP 适配约束

继承 [基础设施约束](../constraints.md) 和 [模块规格](../../../requirements.md)。

- Controller 不查询表、不管理事务、不实施密码或会话规则；仅调用 identity.external。
- 不使用客户端 actorId、cookie、query 或 HttpSession 构造身份；可信 principal 必须由安全链产生。
- 密码/令牌/摘要不写日志或异常消息；原始令牌仅在成功登录响应返回。数据库错误映射为稳定错误，不回传 SQL 或堆栈。
- 三条路由按 [模块设计](../../../design.md) 保持精确范围；测试与验收统一记入模块 acceptance.md。
