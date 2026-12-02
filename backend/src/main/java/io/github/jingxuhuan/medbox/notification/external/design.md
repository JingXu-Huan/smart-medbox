# notification.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-notification-external) · [验收](../acceptance.md#medbox-notification-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；尚无通知渠道、通知任务或 notification_delivery 迁移。

目标：向模块外提供 通知投递 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 NTF-R01 至 NTF-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | NotificationCommands.enqueue | 输入业务幂等键、patientId、接收人引用、原因和最小载荷；返回登记结果，不代表已送达。 |
| 待实现 | NotificationDeliveryQuery | 返回待发送/重试/送达/失败/取消等拟定投递状态与时间，不返回人工处置完成。 |
| 待实现 | DeliveryResult | 显式渠道响应和稳定失败原因；不能将 HTTP 请求成功等同最终送达。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`event`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。
