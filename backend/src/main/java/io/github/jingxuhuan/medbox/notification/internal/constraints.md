# notification.internal：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-notification-internal) · [验收](../acceptance.md#medbox-notification-internal)

## 本包规则

- 其他模块不得依赖本包或子包；通过 external 暴露能力。
- application 编排、domain 管规则、infrastructure 做适配，具体内部依赖方向按 design.md。
- 实现类默认包可见，仅确有跨内部包使用需求才公开。
- 本模块事务、幂等和失败规则继承模块约束，不在局部用例中放宽。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
