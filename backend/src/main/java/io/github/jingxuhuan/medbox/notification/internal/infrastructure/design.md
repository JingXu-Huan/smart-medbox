# notification.internal.infrastructure：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-notification-internal-infrastructure) · [验收](../../acceptance.md#medbox-notification-internal-infrastructure)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

当前仅有分层占位；尚无通知渠道、通知任务或 notification_delivery 迁移。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- NotificationRepository：幂等登记、领取和尝试结果持久化。
- NotificationChannel：实际渠道客户端，由基础设施实现。
- Identity 授权通过 identity.external 查询，不依赖 event 内部类或告警表。

- notification_delivery 为后续表，V1 尚未建立。
- 拟定唯一业务键包含来源事件/告警、接收人和渠道；状态与尝试明细需新增迁移。
- 告警事实及人工处理归 event，通知模块不直接修改其表。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

通知任务登记可加入调用方事务；外部发送只在提交后发生。渠道请求与本地状态保存不能组成数据库原子事务，需按渠道能力做稳定 ID 去重和结果对账。

未来 HTTP 入口归 internal.infrastructure.web；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。
