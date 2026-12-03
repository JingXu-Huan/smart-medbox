# report.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-report-internal-application) · [验收](../../acceptance.md#medbox-report-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

新增管理端今日与 7/30 日计划任务查询源码；确认链路未接入，完成率等指标明确未知，CSV 和真实依从性统计仍待实现。

本层落实 统一授权查询与报表 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 将 HTTP 或工具输入转换为同一个查询 DTO，验证时间范围、分页和允许的过滤字段。
2. 经 identity.external 校验当前对象权限，再调用 prescription/device/event/inventory 的公开查询接口。
3. 按任务键合并最新有效结果与同步状态，应用统一时区和分类口径。
4. 返回统一结果给页面/CSV/Agent；长时间导出在读取或交付阶段重新核验权限，具体一致性策略实施前确定。

本层已有本轮管理端适配用例；上面涉及其他业务的完整流程仍为后续实现顺序。

## 事务、幂等和失败

只读聚合不得改变业务事实；跨模块多次读取的一致性、分页快照与导出过程的撤销处理需要明确，不把分散读取宣称为同一数据库快照。

- 未授权/已撤销、非法时间区间和不支持的筛选：拒绝，不返回空成功掩盖权限错误。
- 依赖查询失败或数据待同步：明确不完整状态，不填造零值或服药结论。
- CSV 中来源于用户文本的单元格应按表格软件可解释内容处理，避免公式被误执行。

允许的跨模块依赖：`identity.external`、`prescription.external`、`device.external`、`event.external`、`inventory.external`。同一数据库中的协作用例也不能直接读取对方实体或表。


## 管理端适配设计（RPT-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。


## 本轮源码责任

ManagementReportService 通过 prescription.external.ManagementPlans.tasks 获取按快照生效区间去重的已发布任务，不跨表查询。序列填完整自然日，但确认与率保持 null；report Controller 的库存查询使用 inventory.external。
