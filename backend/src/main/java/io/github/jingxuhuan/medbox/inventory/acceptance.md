# 库存与领用台账：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| INV-AC01 | 无效扣减来源 | 只收到 LID_OPENED、提醒或在线变化 | 库存不扣减。 |
| INV-AC02 | 业务去重 | 并发处理同一确认的多个消息 | 只存在一条有效领用，余额只减少一次。 |
| INV-AC03 | 账务更正 | 对既有确认修正数量并查询历史 | 追加调整可追踪原记录，余额与有效台账一致且单位不混合。 |

证据与测试状态：SC-5；当前没有库存实现或业务测试。

## medbox.inventory.external

<a id="medbox-inventory-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.inventory.internal

<a id="medbox-inventory-internal"></a>

- 模块 INV-AC01 至 INV-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.inventory.internal.application

<a id="medbox-inventory-internal-application"></a>

- INV-AC01：库存不扣减。
- INV-AC02：只存在一条有效领用，余额只减少一次。
- INV-AC03：追加调整可追踪原记录，余额与有效台账一致且单位不混合。

SC-5；当前没有库存实现或业务测试。

[领域模型](internal/domain/design.md) · [端口实现](internal/infra/design.md) · [分层协作](internal/design.md)

## medbox.inventory.internal.domain

<a id="medbox-inventory-internal-domain"></a>

- 库存不扣减。
- 只存在一条有效领用，余额只减少一次。
- 追加调整可追踪原记录，余额与有效台账一致且单位不混合。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.inventory.internal.infra

<a id="medbox-inventory-internal-infra"></a>

- 重复有效确认：返回既有领用结果，不再扣减。
- 数量、单位、药品/仓位归属不匹配：拒绝或待人工核实，不静默换算。
- 余额不足或负数策略尚未定案：显式返回待处理结果，不擅自写入无法解释的库存。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-5；当前没有库存实现或业务测试。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-5；当前没有库存实现或业务测试。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。


## 2026-12-03 管理端适配

INV-M01-AC：总是返回 1 至 6 仓并逐次鉴权；无读数时无低库存结论，不产生领用或补货账务。

验证状态：新增验收目标；未执行测试、迁移或联调。
