# 事件入账与任务结果：需求规格

## 范围与当前状态

把设备事实和人工确认写成可追溯业务记录，协调去重、任务结果、领用、异常与更正。

新增管理端关注事项查询及追加处置源码；设备事件生产/入账、取药确认及更正链仍未实现，查询明确标识数据链路不可用。

已有依据：[V1__foundation.sql](../../../../../../resources/db/migration/V1__foundation.sql)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| EVT-R01 | 入站可信性 | 认证身份、topic、payload、schema、历史绑定与任务关联必须可验证；occurredAt 与 receivedAt 分别保存。 |
| EVT-R02 | 双重幂等 | deviceId + messageId 唯一；同 ID 不同内容拒绝并审计；同一任务的重复有效确认不能再次扣库存。 |
| EVT-R03 | 事实语义 | LID_OPENED 只说明开盖；INTAKE_CONFIRMED 只说明取药确认；二者均不能证明实际服药，故障不作为漏药证据。 |
| EVT-R04 | 归属与更正 | 合法迟到事件关联历史计划和归属；更正追加记录保留原事实；缺失同步、异常时钟和离线先标待核实。 |
| EVT-R05 | 原子入账 | inbox、任务结果、库存领用和告警更新同事务成功后才进入业务确认；业务确认通道未决，不能反用 event/ack。 |

## medbox.event.internal.domain 的局部需求

- EVT-R01：认证身份、topic、payload、schema、历史绑定与任务关联必须可验证；occurredAt 与 receivedAt 分别保存。
- EVT-R02：deviceId + messageId 唯一；同 ID 不同内容拒绝并审计；同一任务的重复有效确认不能再次扣库存。
- EVT-R03：LID_OPENED 只说明开盖；INTAKE_CONFIRMED 只说明取药确认；二者均不能证明实际服药，故障不作为漏药证据。
- EVT-R04：合法迟到事件关联历史计划和归属；更正追加记录保留原事实；缺失同步、异常时钟和离线先标待核实。
- EVT-R05：inbox、任务结果、库存领用和告警更新同事务成功后才进入业务确认；业务确认通道未决，不能反用 event/ack。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。


## 2026-12-03 管理端适配

EVT-M01（CONST-03/04/05/06/09/10）：提供待关注事项查询和追加处理记录。解决仅关闭事项，暂缓为服务端当前时间加 30 分钟，时间到后查询重新可见；两者均不创建取药确认、不改库存、不增加完成次数。event.manage 仅默认授予 MANAGER。


## MyBatis-Plus 持久化约束（CONST-11）

数据库访问遵守 CONST-11；保持现有业务行为、鉴权和事务边界。
