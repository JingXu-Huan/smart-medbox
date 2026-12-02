# notification.external：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-notification-external) · [验收](../acceptance.md#medbox-notification-external)

## 本包规则

- 仅放公开用例接口和显式 DTO，不引用 internal 类型、数据库实体或框架/SDK 类型。
- 公开结果应可脱离数据库会话读取，不泄漏内部可变集合、密钥或未授权字段。
- 需要身份的用例只接受服务端认证后传递的可信上下文；前端/模型字段不能声明自己已获授权。
- 新增/修改契约先定义必填、可空、幂等和失败语义，再同步调用方与验收。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
