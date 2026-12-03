# event.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-event-external) · [验收](../acceptance.md#medbox-event-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

新增管理端关注事项查询及追加处置源码；设备事件生产/入账、取药确认及更正链仍未实现，查询明确标识数据链路不可用。

目标：向模块外提供 事件入账与任务结果 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 EVT-R01 至 EVT-R05。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | DeviceEventIngestion | 接收可信认证上下文及规范化信封，返回已入账/原结果/拒绝；返回值不是已实现的 MQTT 回执。 |
| 待实现 | ConfirmationCommands | 本人确认、GUARDIAN_PROXY 代录和追加更正，保留 actorId、patientId、source、被更正记录引用。 |
| 待实现 | TaskResultQuery / EventQuery | 提供历史任务、同步完整性、异常、确认和更正链 DTO，供 report 使用统一口径。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`report`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。


## 管理端适配设计（EVT-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
