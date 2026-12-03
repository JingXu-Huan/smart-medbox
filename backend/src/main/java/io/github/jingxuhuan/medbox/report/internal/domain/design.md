# report.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-report-internal-domain) · [验收](../../acceptance.md#medbox-report-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前领域包只有职责占位，下表是建议建模；类名、属性和聚合边界需随首个用例细化。

业务依据：[模块规格](../../requirements.md) RPT-R01 至 RPT-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| ReportFilter / TimeRange | 有限查询条件、时区、分页和时间范围。 |
| TaskClassificationPolicy | 确认、待同步、故障、疑似漏药等统计口径。 |
| ReportRow / ReportSummary | 领域层统计概念；最终对外 DTO 在 external。 |
| RevisionSelectionPolicy | 有效修订与历史追溯选择。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- 读取数据优先调用其他模块 external 的批量查询，不跨模块直接查表。
- 如需专用报表投影，先定义归本模块所有的数据与同步一致性设计，再新增迁移。
- CsvWriter / ExportStorage：输出适配；不能包含未授权数据。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
