# device.internal.infra：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-device-internal-infra) · [验收](../../acceptance.md#medbox-device-internal-infra)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已有设备配对、绑定、凭据及 WebSocket 握手源码；计划下发、业务入账和可靠消息链路尚未完整实现或验证。历史 MQTT 回调默认拒绝。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- DeviceRepository / BindingHistoryRepository：当前和历史绑定、并发更新。
- DeviceCredentialStore：签发/撤销凭据与安全比对。
- CommandOutboxRepository / CommandPublisher：事务入队和提交后投递；MQTT 类型不进入领域层。

- 现有 device：id、patient_id、binding_epoch、applied_plan_version、created_at。
- 现有 message_outbox：稳定 id、device_id、topic、payload、expires_at、attempts、next_attempt_at、published_at。
- 历史绑定、凭据、应用拒绝原因、连接代次/observedAt、outbox 领取与终止策略尚无完整结构，需新增迁移。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

绑定、历史归属及凭据撤销同事务提交；操作日志在提交后输出；DeviceCommandQueue 必须加入发布方同一事务。Broker IO 在提交后执行；发布与更新 published_at 之间允许重试，靠稳定 ID 去重。

已有子包：[mqtt](mqtt/design.md)、[web](web/design.md)。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。

## 管理端适配设计（DEV-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。


## 本轮源码责任

MyBatisDeviceManagementStore 只访问 device_reminder_preference 与设备拥有的 message_outbox；WebSocket 信封以稳定 commandId 原样入队，本轮不启动分发器。

## DEV-R10 的设备指针查询

`MyBatisDevicePairingStore` 按患者 ID 查询最多两条设备当前指针，返回给应用层判断无绑定、一致绑定或重复/不一致历史；不跨模块读取身份私有表。确认记录复用 V8 配对会话与 V9 幂等表，不回填旧绑定。真实 PostgreSQL 执行尚未验证。


## MyBatis-Plus 持久化约束（CONST-11）

本模块管理端仓储统一改用 MyBatis-Plus Mapper 与参数化 SQL；继续参与调用方事务，保持行锁、冲突处理和 JSONB 转换。
