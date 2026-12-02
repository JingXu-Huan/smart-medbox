# prescription.internal.application：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-prescription-internal-application) · [验收](../../acceptance.md#medbox-prescription-internal-application)

## 本包规则

- 应用层负责事务、权限和用例协调，依赖本模块领域与其他模块 external；不依赖具体基础设施实现。
- 执行业务前核对当前对象授权；重试、并发、迟到事实按所属模块需求处理。
- 事务与副作用的边界以模块 constraints/design 为准；不能用独立事务拆开要求原子提交的协作。
- HTTP 对象、JDBC/SDK 对象不作为用例输入；失败不能回退成伪造业务成功。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
