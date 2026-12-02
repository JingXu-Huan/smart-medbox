# notification.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-notification-internal-application) · [验收](../../acceptance.md#medbox-notification-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；尚无通知渠道、通知任务或 notification_delivery 迁移。

本层落实 通知投递 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. event 在入账事务中登记通知意图，或使用已确定的提交后可靠机制；失败恢复策略实施前明确。
2. 事务提交后的工作器领取任务，核对当前接收人授权和业务引用。
3. 通过渠道端口发送，记录稳定任务 ID、渠道响应和尝试次数。
4. 瞬时失败受限重试；撤销则停止敏感投递；人工处置由 event 的告警流程负责。

本层当前无 Java 用例实现；上面的流程是实现顺序。

## 事务、幂等和失败

通知任务登记可加入调用方事务；外部发送只在提交后发生。渠道请求与本地状态保存不能组成数据库原子事务，需按渠道能力做稳定 ID 去重和结果对账。

- 渠道超时/不确定结果：记录待对账或受限重试，不伪造送达。
- 授权已撤销或接收人失效：停止敏感投递并留下原因。
- 永久渠道错误：显式失败，保留后续人工跟进入口，不自动处理业务告警。

允许的跨模块依赖：`identity.external`。同一数据库中的协作用例也不能直接读取对方实体或表。
