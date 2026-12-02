# project.infrastructure.web：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../../requirements.md) · [模块设计](../../../design.md) · [模块约束](../../../constraints.md) · [任务](../../../tasks.md#medbox-project-internal-infrastructure-web) · [验收](../../../acceptance.md#medbox-project-internal-infrastructure-web)

## 本包规则

- GET /api/v1/project 保持匿名只读和既定七字段 JSON，businessReady 当前为 false。
- Controller 只调用 ProjectQuery，不直接引用 device.internal 或拼接主题。
- 不为项目说明引入写库、设备动作、Broker 探测或模型调用。
- 字段/阶段变更先同步 requirements/design 与 ModuleWiringTest，不伪造成功信息。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
