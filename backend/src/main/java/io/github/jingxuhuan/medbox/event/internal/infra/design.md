# event.internal.infra：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-event-internal-infra) · [验收](../../acceptance.md#medbox-event-internal-infra)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

新增管理端关注事项查询及追加处置源码；设备事件生产/入账、取药确认及更正链仍未实现，查询明确标识数据链路不可用。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- InboxRepository：唯一写入、原内容/结果读取与原子处理标记。
- TaskExecutionRepository / ConfirmationRepository：任务投影、事实和追加更正。
- AlertRepository / Clock：告警与明确时钟；外部模块只经 external 调用。

- 现有 message_inbox：device_id + message_id 唯一，payload、occurred_at、received_at、processed_at。
- 后续确认/confirmation_revision、任务执行投影、alert 与幂等处理结果等结构由本模块管理；plan_task 定义归 prescription。
- 同 ID 内容一致性、原处理结果、任务确认唯一约束和历史归属需进一步迁移；仅 V1 唯一键不足以完成业务幂等。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

本模块是事件入账事务的协调入口；inventory 公开领用操作必须参与同一事务，失败时所有账务回滚。notification 仅登记待投递工作，实际发送在提交后。

未来 HTTP 入口归 internal.infra.web；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。


## 管理端适配设计（EVT-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。


## 本轮源码责任

MyBatisFollowUpStore 只访问 follow_up_issue/follow_up_action，保留原始事项及追加处置；超期暂缓通过查询条件重新可见。本轮没有对客户端开放事项创建。


## MyBatis-Plus 持久化约束（CONST-11）

本模块管理端仓储统一改用 MyBatis-Plus Mapper 与参数化 SQL；继续参与调用方事务，保持行锁、冲突处理和 JSONB 转换。
