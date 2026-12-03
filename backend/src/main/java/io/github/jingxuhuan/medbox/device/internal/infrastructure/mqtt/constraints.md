# device.infrastructure.mqtt：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../../requirements.md) · [模块设计](../../../design.md) · [模块约束](../../../constraints.md) · [任务](../../../tasks.md#medbox-device-internal-infrastructure-mqtt) · [验收](../../../acceptance.md#medbox-device-internal-infrastructure-mqtt)

## 本包规则

- 主题恰好六个，schema、方向、QoS 和 retain 均以 MQTT v0.1 为准；不擅自增加主题。
- 设备 ID 只允许 [A-Za-z0-9_-]{1,64}，拒绝 /、+、#、空白和超长标识。
- MqttTopics 与 Kind 保持包内封装，对外仅暴露 DeviceProtocolQuery。
- 命令重试保留 ID、版本和内容；设置过期，不把 PUBACK 写成 APPLIED 或业务入账。
- event/ack 仅作设备到服务端的计划回执；待业务入账通道定案后再实现相应确认。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
