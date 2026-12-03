# notification.internal.domain：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-notification-internal-domain) · [验收](../../acceptance.md#medbox-notification-internal-domain)

## 本包规则

- 仅依赖 JDK 和本模块领域类型，不依赖 Spring、HTTP、MQTT、JDBC、应用层或其他业务模块。
- 聚合构造、状态转换与修订方法落实 requirements.md 的不变量，不允许绕过。
- 有数量时使用 BigDecimal 与明确单位；有计划时间时用 UTC Instant 并保留 IANA 时区，不取服务器默认时区。
- 需要的仓储等端口在领域/应用定义，由 infrastructure 实现；不暴露可变内部集合。
- 只为当前用例建模；尚未定案的模型/表不写成已有实现。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
