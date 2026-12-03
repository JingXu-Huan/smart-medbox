# report.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-report-external) · [验收](../acceptance.md#medbox-report-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

新增管理端今日与 7/30 日计划任务查询源码；确认链路未接入，完成率等指标明确未知，CSV 和真实依从性统计仍待实现。

目标：向模块外提供 统一授权查询与报表 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 RPT-R01 至 RPT-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 待实现 | AuthorizedReportQuery | 输入可信 actor、patientId、时间区间、IANA 时区、设备/任务状态与分页，返回摘要和任务明细 DTO。 |
| 待实现 | ReportExport | 复用相同查询条件与授权结果生成 CSV，不单独读取未授权明细；大导出策略待定。 |
| 待实现 | FollowUpQuery | 返回待核实、疑似漏药、故障和更正依据；明确原因、来源与统计时间点。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：`agent`。

待实现接口在落代码前补齐必填/可空字段、分页、来源、幂等键与稳定失败语义；不提前承诺 HTTP 路径或错误码文本。


## 管理端适配设计（RPT-M01）

本包按模块新增规格实现对应公开 DTO、用例或适配器；公开边界、输入/输出和失败语义见仓库 docs/management-backend-api.md；尚未运行验证。
