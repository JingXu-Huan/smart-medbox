# device.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-device-external) · [验收](../acceptance.md#medbox-device-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现 DeviceProtocolQuery、六主题构造器和始终拒绝的 MQTT HTTP 回调；绑定、凭据、消息客户端与下发用例尚未实现。

目标：向模块外提供 设备绑定与通信 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 DEV-R01 至 DEV-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 已实现 | DeviceProtocolQuery.topicTemplates() | 无参数，返回 List<String>，按 PLAN、REMIND、ACK、INTAKE、DEVICE、ONLINE 顺序给出六个 medbox/{id}/... 模板。 |
| 待实现 | DeviceBindingQuery / DeviceBindingCommands | 当前绑定查询、合法历史绑定核对、换绑和凭据撤销；结果包含设备、患者、纪元和归属。 |
| 待实现 | DeviceCommandQueue | 接收已核对的计划/暂停/提醒快照与稳定 commandId，加入调用方事务写 outbox；返回入队结果，不表示设备应用。 |
| 待实现 | DeviceStateCommands / DeviceStateQuery | 经校验的计划回执与连接状态更新/查询；以 commandId、bindingEpoch、planVersion、connectionId 关联。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`project`、`prescription`、`event`、`report`。

DeviceProtocolQuery 是当前唯一已实现契约；命令“已入队”、Broker“已接收”和设备“已应用”必须使用不同语义。


## 管理端适配设计（DEV-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
