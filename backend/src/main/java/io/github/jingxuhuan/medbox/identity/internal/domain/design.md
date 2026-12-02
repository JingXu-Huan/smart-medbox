# identity.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-identity-internal-domain) · [验收](../../acceptance.md#medbox-identity-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前领域包只有职责占位，下表是建议建模；类名、属性和聚合边界需随首个用例细化。

业务依据：[模块规格](../../requirements.md) IDN-R01 至 IDN-R08。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| ActorId / PatientId | 标识值对象，禁止互换角色含义。 |
| Guardianship | 聚合；PENDING、ACTIVE、REVOKED 与操作时间。 |
| AuthorizationPolicy | 本人/有效监护及目标动作的判定。 |
| AuditEntry | 追加审计事实；记录操作来源和目标。 |
| UserAccount / LoginIdentifier | 稳定业务身份、账号状态/认证版本；登录标识规范化和验证状态。 |
| PasswordCredential / AuthSession | 密码变更/锁定与会话过期/撤销依据；密码算法和摘要计算由适配器实现。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- GuardianshipRepository：读取当前关系与约束写入。
- AuditRepository：追加审计，不覆盖旧记录。
- AuthenticationContext：向应用层提供已认证身份，不由 DTO 自报。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
