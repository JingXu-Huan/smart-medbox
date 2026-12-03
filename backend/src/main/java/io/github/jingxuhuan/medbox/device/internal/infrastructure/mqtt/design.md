# device.infrastructure.mqtt：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../requirements.md) · [模块设计](../../../design.md) · [模块约束](../../../constraints.md) · [任务](../../../tasks.md#medbox-device-internal-infrastructure-mqtt) · [验收](../../../acceptance.md#medbox-device-internal-infrastructure-mqtt)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

包名为 `device.internal.infrastructure.mqtt`。现有 MqttTopics 和 MqttDeviceProtocolQuery，只提供主题构造与公开模板；没有 MQTT 连接、订阅、下发或入站处理实现。

## 当前类型

| 类型 | 作用 | 输入输出 |
| --- | --- | --- |
| MqttTopics | 包可见静态工具 | forDevice(deviceId, kind) → medbox/{id}/{suffix} |
| MqttTopics.Kind | 包内枚举 | PLAN、REMIND、ACK、INTAKE、DEVICE、ONLINE |
| MqttDeviceProtocolQuery | @Component，实现 DeviceProtocolQuery | topicTemplates() → 六个 medbox/{id}/... 模板 |

| 顺序 | suffix | QoS | retain |
| --- | --- | --- | --- |
| 1 | cmd/plan | 1 | false |
| 2 | cmd/remind | 1 | false |
| 3 | event/ack | 1 | false |
| 4 | event/intake | 1 | false |
| 5 | event/device | 1 | false |
| 6 | state/online | 1 | true |

当前 forDevice 的非法 deviceId 抛 IllegalArgumentException；deviceId 合法但 kind=null 时由 Objects.requireNonNull 抛 NullPointerException。当前无统一错误转换；未来入口需映射稳定错误而非泄漏异常堆栈。

## 后续适配设计

- 命令从已提交 outbox 读取，稳定 ID 与内容随重试保持一致；根据 expiresAt 设置 MQTT Message Expiry Interval。
- 命令不 retain，设备重连对账与重发当前快照需独立设计。
- 凭据、TLS/WSS、服务身份订阅权限与连接生命周期先定案；不硬编码 Broker 秘密。
- 入站解析与事务入账协调可归 event.infrastructure，通过其用例再更新 device 状态，避免业务层循环依赖。
- event/ack 仅为药盒到服务端计划应用回执，不反向充当业务入账确认。
