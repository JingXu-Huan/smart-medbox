# 统一授权查询与报表：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| RPT-AC01 | 多入口一致 | 使用同一组合筛选请求页面、CSV 和 Agent 工具 | 任务集合、统计值和时区解释一致。 |
| RPT-AC02 | 撤销后访问 | 拿到旧明细/分页条件后撤销授权，再请求明细或导出 | 拒绝且不泄漏原患者数据。 |
| RPT-AC03 | 口径与修订 | 含重复事件、故障、待同步和更正任务的数据集 | 每任务最多一次分类；无开盖等同服药、无故障等同漏药。 |

证据与测试状态：SC-4、SC-5；20 组筛选条件等数字来自验收计划，均为待验证目标。

## medbox.report.external

<a id="medbox-report-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.report.internal

<a id="medbox-report-internal"></a>

- 模块 RPT-AC01 至 RPT-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.report.internal.application

<a id="medbox-report-internal-application"></a>

- RPT-AC01：任务集合、统计值和时区解释一致。
- RPT-AC02：拒绝且不泄漏原患者数据。
- RPT-AC03：每任务最多一次分类；无开盖等同服药、无故障等同漏药。

SC-4、SC-5；20 组筛选条件等数字来自验收计划，均为待验证目标。

[领域模型](internal/domain/design.md) · [端口实现](internal/infra/design.md) · [分层协作](internal/design.md)

## medbox.report.internal.domain

<a id="medbox-report-internal-domain"></a>

- 任务集合、统计值和时区解释一致。
- 拒绝且不泄漏原患者数据。
- 每任务最多一次分类；无开盖等同服药、无故障等同漏药。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.report.internal.infra

<a id="medbox-report-internal-infra"></a>

- 未授权/已撤销、非法时间区间和不支持的筛选：拒绝，不返回空成功掩盖权限错误。
- 依赖查询失败或数据待同步：明确不完整状态，不填造零值或服药结论。
- CSV 中来源于用户文本的单元格应按表格软件可解释内容处理，避免公式被误执行。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-4、SC-5；20 组筛选条件等数字来自验收计划，均为待验证目标。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-4、SC-5；20 组筛选条件等数字来自验收计划，均为待验证目标。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。


## 2026-12-03 管理端适配

RPT-M01-AC：按实际 7/30 个自然日返回，不使用固定星期样本；计划任务按绑定快照生效区间去重；处理异常不增加确认；无数据不返回 100% 或虚构趋势。

验证状态：新增验收目标；未执行测试、迁移或联调。
