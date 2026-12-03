# 处方核对与计划版本：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| RX-AC01 | 人工核对门槛 | 给定缺少单位或未经人工核对的候选字段，执行发布 | 拒绝且无新计划/outbox；模型成功响应不能替代核对。 |
| RX-AC02 | 发布原子性 | 发布时模拟 outbox 入队失败 | 计划版本、任务和对应操作者/来源字段按原子要求回滚；回滚只输出失败日志。 |
| RX-AC03 | 不可变版本 | 连续发布两个版本并读取旧版本 | 旧快照保留，新版本严格递增；PUBLISHED 不被解释为 APPLIED。 |

证据与测试状态：SC-1、SC-2；当前没有处方用例测试，候选字段验收使用合成处方。

## medbox.prescription.external

<a id="medbox-prescription-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.prescription.internal

<a id="medbox-prescription-internal"></a>

- 模块 RX-AC01 至 RX-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.prescription.internal.application

<a id="medbox-prescription-internal-application"></a>

- RX-AC01：拒绝且无新计划/outbox；模型成功响应不能替代核对。
- RX-AC02：计划版本、任务和对应操作者/来源字段按原子要求回滚；回滚只输出失败日志。
- RX-AC03：旧快照保留，新版本严格递增；PUBLISHED 不被解释为 APPLIED。

SC-1、SC-2；当前没有处方用例测试，候选字段验收使用合成处方。

[领域模型](internal/domain/design.md) · [端口实现](internal/infra/design.md) · [分层协作](internal/design.md)

## medbox.prescription.internal.domain

<a id="medbox-prescription-internal-domain"></a>

- 拒绝且无新计划/outbox；模型成功响应不能替代核对。
- 计划版本、任务和对应操作者/来源字段按原子要求回滚；回滚只输出失败日志。
- 旧快照保留，新版本严格递增；PUBLISHED 不被解释为 APPLIED。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.prescription.internal.infra

<a id="medbox-prescription-internal-infra"></a>

- 未核对、字段缺失、非法数量/仓号/时间或绑定变化：发布失败并给出可操作原因。
- 并发发布：乐观并发或唯一约束拒绝冲突，不能覆盖旧快照。
- 投递失败：保留已提交版本和 outbox 待重试，不伪造设备已应用。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-1、SC-2；当前没有处方用例测试，候选字段验收使用合成处方。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-1、SC-2；当前没有处方用例测试，候选字段验收使用合成处方。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。

## RX-AC04：提取候选

[候选提取验收](../../../../../../../../../docs/medication-plan-extraction.md)：未知字段保留空值；非法数量、日期/仓位、时刻和伪造引用被拒绝；结果不产生批准、版本或设备命令。CandidatePlanPolicyTest 为测试源码，本轮未执行。

## 绑定纪元计划版本验收目标（未执行）

- RX-AC-DEVICE-VERSION01：同一设备与纪元从版本 1 开始递增；更换计划 ID、暂停/恢复/取消不重置；换绑新纪元从 1 开始。
- RX-AC-DEVICE-VERSION02：并发发布在绑定校验和版本分配的同一事务中串行化，唯一约束兜底；失败回滚时不对外宣称发布或应用成功。
- RX-AC-DEVICE-VERSION03：取消计划或重启设备后仍保留版本高水位，旧版本和旧纪元无法覆盖当前状态；重复同一命令返回原结果，不重复执行。


## 2026-12-03 管理端适配

RX-M01-AC：未核对、非法数量、重复时点、日期倒置、夏令时不存在/歧义时刻拒绝；同幂等键同请求返回原结果，异内容冲突；启停已发布方案必须同时提供设备与预期纪元并入队新聚合快照。

验证状态：新增验收目标；未执行测试、迁移或联调。


## MyBatis-Plus 持久化约束（CONST-11）

持久化实现改为 MyBatis-Plus Mapper 后，现有数据库集成场景应覆盖行锁、幂等、事务回滚与对象授权；本轮未执行。

### RX-M01-AC：发布失败回滚回归（CONST-05/09/11）

在真实 PostgreSQL 中调用管理端发布用例，并在设备网关入队时注入唯一可识别的失败。必须观察到该注入错误；计划、修订、幂等记录、计划版本、任务和设备 outbox 均不得提交。用例不在测试外层包事务，保留生产网关强制加入调用方事务的约束。修复前 CI #23 的故障注入在测试装配阶段失败，修复后以 CI 执行结果为准。
