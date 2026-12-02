# 通知投递：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| NTF-AC01 | 提交后发送 | 事件入账事务回滚 | 不产生对外通知；已提交意图可被可靠领取。 |
| NTF-AC02 | 撤销与重试 | 首次发送失败后撤销授权，再触发重试 | 不再发送患者敏感信息，记录停止原因。 |
| NTF-AC03 | 状态语义 | 渠道确认一次送达并重复执行同一任务 | 不重复创建通知，业务告警不会被标为人工处理完成。 |

证据与测试状态：SC-4、SC-5；当前没有通知渠道联调或投递测试。

## medbox.notification.external

<a id="medbox-notification-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- 未实现接口不返回演示成功，也不标记为已完成。

[应用实现](internal/application/design.md) · [技术适配](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.notification.internal

<a id="medbox-notification-internal"></a>

- 模块 NTF-AC01 至 NTF-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.notification.internal.application

<a id="medbox-notification-internal-application"></a>

- NTF-AC01：不产生对外通知；已提交意图可被可靠领取。
- NTF-AC02：不再发送患者敏感信息，记录停止原因。
- NTF-AC03：不重复创建通知，业务告警不会被标为人工处理完成。

SC-4、SC-5；当前没有通知渠道联调或投递测试。

[领域模型](internal/domain/design.md) · [端口实现](internal/infrastructure/design.md) · [分层协作](internal/design.md)

## medbox.notification.internal.domain

<a id="medbox-notification-internal-domain"></a>

- 不产生对外通知；已提交意图可被可靠领取。
- 不再发送患者敏感信息，记录停止原因。
- 不重复创建通知，业务告警不会被标为人工处理完成。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.notification.internal.infrastructure

<a id="medbox-notification-internal-infrastructure"></a>

- 渠道超时/不确定结果：记录待对账或受限重试，不伪造送达。
- 授权已撤销或接收人失效：停止敏感投递并留下原因。
- 永久渠道错误：显式失败，保留后续人工跟进入口，不自动处理业务告警。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-4、SC-5；当前没有通知渠道联调或投递测试。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## 当前验证状态

SC-4、SC-5；当前没有通知渠道联调或投递测试。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。
