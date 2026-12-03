# identity.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-identity-internal-domain) · [验收](../../acceptance.md#medbox-identity-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前已有 UserAccount 和 PasswordAccount：前者提供稳定身份/状态/认证版本快照和 ACTIVE 判定，后者表达临时锁定、失败阈值和到期后重置窗口。密码编码与时间读取仍由适配/应用层提供。其他模型仍是建议建模。

业务依据：[模块规格](../../requirements.md) IDN-R01 至 IDN-R08。

账号密码补充规格为 IDN-R09 至 IDN-R13。PasswordAccount 不验证哈希，只管理失败状态；敏感 toString 脱敏。会话目前由用例/仓储直接处理字段，不为了分层再制造空聚合；监护模型尚未实现。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| ActorId / PatientId | 标识值对象，禁止互换角色含义。 |
| Guardianship | 聚合；PENDING、ACTIVE、REVOKED 与操作时间。 |
| AuthorizationPolicy | 本人/有效监护及目标动作的判定。 |
| UserAccount / LoginIdentifier | 稳定业务身份、账号状态/认证版本；登录标识规范化和验证状态。 |
| PasswordCredential / AuthSession | 密码变更/锁定与会话过期/撤销依据；密码算法和摘要计算由适配器实现。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- GuardianshipRepository：读取当前关系与约束写入。
- AuthenticationContext：向应用层提供已认证身份，不由 DTO 自报。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
