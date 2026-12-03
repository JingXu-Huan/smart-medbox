# report.internal.infra：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-report-internal-infra) · [验收](../../acceptance.md#medbox-report-internal-infra)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

新增管理端今日与 7/30 日计划任务查询源码；确认链路未接入，完成率等指标明确未知，CSV 和真实依从性统计仍待实现。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- 读取数据优先调用其他模块 external 的批量查询，不跨模块直接查表。
- 如需专用报表投影，先定义归本模块所有的数据与同步一致性设计，再新增迁移。
- CsvWriter / ExportStorage：输出适配；不能包含未授权数据。

- 当前无报表专属表，不能声称已有可查询业务数据。
- 计划定义由 prescription、执行/更正由 event、设备状态由 device、库存由 inventory 管理。
- 避免通过联表绕过其他模块授权；初期按公开 DTO 聚合，性能不足再形成投影设计决策。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

只读聚合不得改变业务事实；跨模块多次读取的一致性、分页快照与导出过程的撤销处理需要明确，不把分散读取宣称为同一数据库快照。

未来 HTTP 入口归 internal.infra.web；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。


## 管理端适配设计（RPT-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
