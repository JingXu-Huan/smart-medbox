# identity.internal.infra：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-identity-internal-infra) · [验收](../../acceptance.md#medbox-identity-internal-infra)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已新增账号密码登录、失败锁定、会话签发/验证/撤销及 HTTP 安全适配源码；V3/V4 迁移和本轮代码均未在本地执行验证。注册/开通、改密、邮箱/手机号验证及对象/监护授权仍未实现。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- GuardianshipRepository：读取当前关系与约束写入。
- AuthenticationContext：向应用层提供已认证身份，不由 DTO 自报。

- app_user 的状态、认证版本和时间，user_login_identifier、user_password_credential、auth_session 的 V3 表结构见 [模块设计](../../design.md#数据与异常) 和 [数据模型](../../../../../../../../../../../docs/data-model.md)。JdbcAuthenticationStore 实现四表的认证读写，AuthenticationConfiguration 装配 BCrypt、SecureRandom/SHA-256、UTC Clock 和独立认证事务；这些组件均排除 local，尚未运行验证。
- 现有 guardianship：状态检查、自我代办检查、ACTIVE 部分唯一索引；关系变更仓储尚未实现。
- V4 安全移除历史空 audit_log，非空时保留记录并停止迁移；操作日志不再建表。业务操作者/来源字段由所属业务记录保存。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

V3 兼容旧资料，不初始化用户名、密码或会话。用户名密码、摘要查询及撤销已有源码，无新增迁移；过期会话定期清理、注册唯一性冲突及渠道验证仍待后续用例。DatabaseSmokeTest 与 AccountAuthenticationIntegrationTest 均未在本轮执行。

## 事务与 IO

关系变更与自身操作者/来源等字段同事务提交；操作日志在提交后输出，不参与数据库事务。禁止缓存过期的“允许”结果绕过当前授权。

HTTP 入口已有 internal.infra.web.AuthenticationController，设计与约束见 web 子包；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

认证 HTTP 错误由 Controller 异常映射与 bootstrap.security 过滤器返回稳定 code/traceId，不输出堆栈；不声称已实现全仓统一错误处理。日志不含完整处方、令牌、密钥或真实患者内容。
