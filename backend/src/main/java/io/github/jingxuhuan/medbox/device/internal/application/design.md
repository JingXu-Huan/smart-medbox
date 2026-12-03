# device.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-device-internal-application) · [验收](../../acceptance.md#medbox-device-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现 DeviceProtocolQuery、六主题构造器和始终拒绝的 MQTT HTTP 回调；绑定、凭据、消息客户端与下发用例尚未实现。

本层落实 设备绑定与通信 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 管理用例先以 identity.external 逐对象鉴权，再读取绑定与设备状态。
2. 换绑时原子更新纪元、历史归属与凭据撤销；命令入队时核对绑定、版本与有效期。
3. outbox 工作器在业务事务提交后发布，重试沿用 commandId 和内容。
4. 入站事件由 event 用例统一入账；device 通过公开契约接收经关联校验的应用/连接状态变化，避免 device 与 event 的应用层互相依赖。

当前本层尚无应用服务。DeviceProtocolQuery 是只读技术元数据，由 MQTT 基础设施直接实现；后续绑定、凭据和命令入队才进入应用层。

## 事务、幂等和失败

绑定、历史归属及凭据撤销同事务提交；操作日志在提交后输出；DeviceCommandQueue 必须加入发布方同一事务。Broker IO 在提交后执行；发布与更新 published_at 之间允许重试，靠稳定 ID 去重。

- 回调当前始终 deny；凭据与 ACL 完成前不能开放 allow。
- 过期命令不发布；失败重试不能改变 ID、版本或内容。
- 旧版本、错误纪元、错误任务或未关联回执不得标为已应用；旧连接离线消息不覆盖新状态。

允许的跨模块依赖：`identity.external`。同一数据库中的协作用例也不能直接读取对方实体或表。


## 管理端适配设计（DEV-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。


## 本轮源码责任

DeviceManagementService 实现 DeviceManagement 和 DevicePlanGateway；绑定锁定/入队使用 MANDATORY 传播，检查当前设备指针与绑定历史，不把 QUEUED 当 APPLIED。提醒偏好保存使用乐观版本，状态 SAVED_NOT_APPLIED。
