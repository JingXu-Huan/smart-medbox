# 身份与监护授权：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

当前仅有分层占位；V1 已建立 app_user、guardianship、audit_log，登录和授权用例尚未实现。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infrastructure/design.md)

允许依赖：无业务模块依赖。

使用方：`device`、`prescription`、`event`、`inventory`、`report`、`agent`、`notification`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 从认证适配层取得 actorId，拒绝未认证业务调用。
2. 校验对象与操作，再读取本人或当前监护关系。
3. 校验关系状态并执行允许的关系变更，禁止自我授权。
4. 在业务事务中记录代办来源与审计；撤销生效后使后续请求立即重新校验。

事务边界：关系激活/撤销与对应审计原子提交；普通业务代办审计加入调用方事务。禁止缓存过期的“允许”结果绕过当前授权。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 待实现 | ObjectAuthorization | 输入可信 actorId、patientId、action、targetId；允许则继续，拒绝则返回稳定的权限错误；不返回内部实体。 |
| 待实现 | GuardianshipCommands / GuardianshipQuery | 创建待处理关系、激活、撤销和授权列表；激活凭证及同意流程实现前先定案。 |
| 待实现 | AuditRecorder | 以显式 DTO 记录 actor、对象、动作、来源和时间；接入调用方事务，不暴露 audit_log 的数据库模型。 |

## 数据与异常

- 现有 app_user：id、display_name、created_at；没有密码、令牌或会话字段。
- 现有 guardianship：状态检查、自我代办检查、ACTIVE 部分唯一索引；尚无登录或关系变更仓储实现。
- 现有 audit_log：actorId、patientId、动作、对象、来源、created_at；更细的拒绝原因等字段需新增迁移，不改 V1。

- 身份缺失、跨对象访问、授权未激活或已撤销：拒绝，不能回落为演示成功。
- 并发激活相同关系：由唯一约束兜底并映射为稳定冲突结果。
- 审计写入失败：要求原子审计的业务操作回滚，不仅打印日志。

## 待决事项

- 登录凭据、会话存储、过期与注销策略。
- 监护关系激活的本人同意或验证机制。
- 授权检查与并发撤销之间的一致性策略、稳定错误码清单。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。
