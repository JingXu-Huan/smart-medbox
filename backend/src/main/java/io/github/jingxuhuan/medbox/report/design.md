# 统一授权查询与报表：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

新增管理端今日与 7/30 日计划任务查询源码；确认链路未接入，完成率等指标明确未知，CSV 和真实依从性统计仍待实现。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infra/design.md)

允许依赖：[identity.external](../identity/external/design.md)、[prescription.external](../prescription/external/design.md)、[device.external](../device/external/design.md)、[event.external](../event/external/design.md)、[inventory.external](../inventory/external/design.md)

使用方：`agent`。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 将 HTTP 或工具输入转换为同一个查询 DTO，验证时间范围、分页和允许的过滤字段。
2. 经 identity.external 校验当前对象权限，再调用 prescription/device/event/inventory 的公开查询接口。
3. 按任务键合并最新有效结果与同步状态，应用统一时区和分类口径。
4. 返回统一结果给页面/CSV/Agent；长时间导出在读取或交付阶段重新核验权限，具体一致性策略实施前确定。

事务边界：只读聚合不得改变业务事实；跨模块多次读取的一致性、分页快照与导出过程的撤销处理需要明确，不把分散读取宣称为同一数据库快照。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 待实现 | AuthorizedReportQuery | 输入可信 actor、patientId、时间区间、IANA 时区、设备/任务状态与分页，返回摘要和任务明细 DTO。 |
| 待实现 | ReportExport | 复用相同查询条件与授权结果生成 CSV，不单独读取未授权明细；大导出策略待定。 |
| 待实现 | FollowUpQuery | 返回待核实、疑似漏药、故障和更正依据；明确原因、来源与统计时间点。 |

## 数据与异常

- 当前无报表专属表，不能声称已有可查询业务数据。
- 计划定义由 prescription、执行/更正由 event、设备状态由 device、库存由 inventory 管理。
- 避免通过联表绕过其他模块授权；初期按公开 DTO 聚合，性能不足再形成投影设计决策。

- 未授权/已撤销、非法时间区间和不支持的筛选：拒绝，不返回空成功掩盖权限错误。
- 依赖查询失败或数据待同步：明确不完整状态，不填造零值或服药结论。
- CSV 中来源于用户文本的单元格应按表格软件可解释内容处理，避免公式被误执行。

## 待决事项

- 统计分母、状态优先级、修订口径和查询区间端点。
- 大导出分页快照、资源上限和撤销一致性。
- 规模增加时的报表投影和数据更新机制。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。


## 2026-12-03 管理端适配

以当前新版管理端为输入；具体 HTTP 契约和事务边界见仓库 docs/management-backend-api.md。管理端今日与 7/30 日图表复用已发布任务查询；通过各模块 external 聚合，UTC 存储、请求显式 IANA 时区、区间左闭右开。设备确认/同步链路未完成时确认数、按时率、连续达标为 null，dataStatus=UNAVAILABLE。
