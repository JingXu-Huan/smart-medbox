# 事件入账与任务结果：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| EVT-AC01 | 消息与任务幂等 | 同消息重放五次，再用不同消息 ID 重复确认同一任务 | 事实与结果可追溯，同一有效确认只产生一次库存领用。 |
| EVT-AC02 | 事务回滚 | 事件处理中库存更新失败 | inbox、任务、领用和告警不出现部分入账；重试可恢复。 |
| EVT-AC03 | 异常与更正 | 离线待同步任务、晚到合法确认及一次人工修订 | 不提前判漏药；结果可重算，原记录与更正来源完整保留。 |

证据与测试状态：SC-2、SC-3、SC-5；当前没有事件入账实现或已执行的业务测试。

## medbox.event.external

<a id="medbox-event-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.event.internal

<a id="medbox-event-internal"></a>

- 模块 EVT-AC01 至 EVT-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.event.internal.application

<a id="medbox-event-internal-application"></a>

- EVT-AC01：事实与结果可追溯，同一有效确认只产生一次库存领用。
- EVT-AC02：inbox、任务、领用和告警不出现部分入账；重试可恢复。
- EVT-AC03：不提前判漏药；结果可重算，原记录与更正来源完整保留。

SC-2、SC-3、SC-5；当前没有事件入账实现或已执行的业务测试。

[领域模型](internal/domain/design.md) · [端口实现](internal/infra/design.md) · [分层协作](internal/design.md)

## medbox.event.internal.domain

<a id="medbox-event-internal-domain"></a>

- 事实与结果可追溯，同一有效确认只产生一次库存领用。
- inbox、任务、领用和告警不出现部分入账；重试可恢复。
- 不提前判漏药；结果可重算，原记录与更正来源完整保留。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.event.internal.infra

<a id="medbox-event-internal-infra"></a>

- 同 ID 不同内容、身份/任务不匹配：拒绝并保留安全审计，不更新库存。
- 领用或告警写入失败：inbox processed_at 与任务投影一起回滚，后续可安全重试。
- 旧版本事实、连接故障或序号缺口：保留关联证据/待核实，不直接计疑似漏药。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-2、SC-3、SC-5；当前没有事件入账实现或已执行的业务测试。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-2、SC-3、SC-5；当前没有事件入账实现或已执行的业务测试。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。


## 2026-12-03 管理端适配

EVT-M01-AC：非当前授权对象拒绝；重复操作键不重复追加；已解决事项不能再次暂缓；设备事件入账链路未完成时结果明确 dataStatus=UNAVAILABLE，不能把空列表解释为不存在异常。

验证状态：新增验收目标；未执行测试、迁移或联调。


## MyBatis-Plus 持久化约束（CONST-11）

持久化实现改为 MyBatis-Plus Mapper 后，现有数据库集成场景应覆盖行锁、幂等、事务回滚与对象授权；本轮未执行。
