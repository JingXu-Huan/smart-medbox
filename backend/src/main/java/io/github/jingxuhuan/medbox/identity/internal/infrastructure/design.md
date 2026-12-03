# identity.internal.infrastructure：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-identity-internal-infrastructure) · [验收](../../acceptance.md#medbox-identity-internal-infrastructure)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；V1 已建立 app_user、guardianship、audit_log，登录和授权用例尚未实现。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- GuardianshipRepository：读取当前关系与约束写入。
- AuditRepository：追加审计，不覆盖旧记录。
- AuthenticationContext：向应用层提供已认证身份，不由 DTO 自报。

- 现有 app_user：id、display_name、created_at；没有密码、令牌或会话字段。
- 现有 guardianship：状态检查、自我代办检查、ACTIVE 部分唯一索引；尚无登录或关系变更仓储实现。
- 现有 audit_log：actorId、patientId、动作、对象、来源、created_at；更细的拒绝原因等字段需新增迁移，不改 V1。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

关系激活/撤销与对应审计原子提交；普通业务代办审计加入调用方事务。禁止缓存过期的“允许”结果绕过当前授权。

未来 HTTP 入口归 internal.infrastructure.web；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。
