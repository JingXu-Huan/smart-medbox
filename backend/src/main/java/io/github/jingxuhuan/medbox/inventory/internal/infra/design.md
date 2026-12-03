# inventory.internal.infra：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-inventory-internal-infra) · [验收](../../acceptance.md#medbox-inventory-internal-infra)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已增加管理端六仓可用状态查询，无读数时明确返回 UNKNOWN/null；库存台账、领用和真实遥测仍未实现。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- InventoryLedgerRepository：追加台账与按业务键读取原领用。
- StockProjectionRepository：并发安全余额读写。
- 库存对象/药品映射端口：实现前明确药品与仓位切换规则。

- V1 没有库存表；后续 inventory_ledger 与余额/阈值结构需新增迁移。
- 唯一约束应覆盖业务确认的有效领用，而非仅 deviceId + messageId。
- numeric 精度、库存对象键与修订引用结构需定案后迁移；不直接查询 event 的确认表。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

recordConsumption 加入 event 的入账事务，不独立提交；补货/盘点及其操作者/来源字段在本模块事务中提交，操作日志在提交后输出。并发写入由唯一键及锁/版本控制保护。

未来 HTTP 入口归 internal.infra.web；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。


## 管理端适配设计（INV-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
