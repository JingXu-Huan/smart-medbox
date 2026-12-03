# prescription.internal.infrastructure：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-prescription-internal-infrastructure) · [验收](../../acceptance.md#medbox-prescription-internal-infrastructure)

## 本包规则

- 只实现本模块端口及协议/IO 适配，不直接访问其他模块私有表、实体或 internal。
- Controller 只映射协议和校验输入，调用应用契约；业务授权与事务规则不下沉到适配器。
- 迁移集中在 resources/db/migration，新增后续版本，不修改已应用的 V1。
- 外部网络 IO 不进入要求原子的长数据库事务；配置超时、重试与稳定业务标识。
- 日志不含处方全文、令牌、密钥；错误返回稳定语义，不泄漏堆栈。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
