# event.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-event-internal-application) · [验收](../../acceptance.md#medbox-event-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

新增管理端关注事项查询及追加处置源码；设备事件生产/入账、取药确认及更正链仍未实现，查询明确标识数据链路不可用。

本层落实 事件入账与任务结果 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 入站适配解析六主题中允许的上行消息，校验来源、大小、schema 与身份一致性；不把 retained 重放当新事实。
2. 通过 device/prescription 的 external 证明绑定与历史任务，先区分不可信消息和可保留的合法迟到事实。
3. 在一个事务内登记 inbox，匹配任务，调用 inventory.external 追加领用并更新任务结果和告警；重复消息返回原结果。
4. 提交后才安排通知等外部副作用；若需要业务确认，等待协议决策落地后接入，不伪造现有通道。

本层已有本轮管理端适配用例；上面涉及其他业务的完整流程仍为后续实现顺序。

## 事务、幂等和失败

本模块是事件入账事务的协调入口；inventory 公开领用操作必须参与同一事务，失败时所有账务回滚。notification 仅登记待投递工作，实际发送在提交后。

- 同 ID 不同内容、身份/任务不匹配：拒绝并保留安全审计，不更新库存。
- 领用或告警写入失败：inbox processed_at 与任务投影一起回滚，后续可安全重试。
- 旧版本事实、连接故障或序号缺口：保留关联证据/待核实，不直接计疑似漏药。

允许的跨模块依赖：`identity.external`、`device.external`、`prescription.external`、`inventory.external`、`notification.external`。同一数据库中的协作用例也不能直接读取对方实体或表。


## 管理端适配设计（EVT-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。


## 本轮源码责任

ManagementFollowUpService 的解决/暂缓操作通过当前权限和事项锁，持久化幂等重放结果；暂缓按服务端 Clock 延后 30 分钟。完成操作只追加事项处置，不调用确认或库存接口。
