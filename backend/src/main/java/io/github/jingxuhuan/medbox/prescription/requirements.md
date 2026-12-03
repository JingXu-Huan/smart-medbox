# 处方核对与计划版本：需求规格

## 范围与当前状态

保存处方来源与候选字段，经人工核对后形成不可变的设备计划版本，并通过事务 outbox 请求下发。

已定义候选 DTO 与语义校验；新增 ManagementPlans 管理端方案、不可变修订、计划任务和事务 outbox 发布源码。正式处方来源/审批流、设备分发及回执入账仍未完成；本轮未执行验证。

已有依据：[V1__foundation.sql](../../../../../../resources/db/migration/V1__foundation.sql)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

RX-R05：文本提取候选允许明确的未知字段，必须保留原文证据；候选不包含设备命令身份或批准状态。[候选数据结构与验收](../../../../../../../../../docs/medication-plan-extraction.md)是本轮契约基线。

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| RX-R01 | 人工门槛 | 模型输出仅是候选字段；关键字段缺失或有歧义时禁止批准与发布，AI 不能直接发布或更改剂量。 |
| RX-R02 | 版本与状态 | 按 DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED 管理；CANCELLED 为设计状态，转换入口需明确；设备 APPLIED 由 device 单独记录。 |
| RX-R03 | 任务有效性 | 仓号 1–6，数量为正十进制定点数并带单位；任务时间在计划有效区间内，windowEnd 不早于 scheduledAt；保存 IANA 时区。 |
| RX-R04 | 不可变与可靠发布 | 已发布快照不可原地覆盖；同一设备和 bindingEpoch 下版本递增，版本写入与下发 outbox 原子提交。 |

## medbox.prescription.internal.domain 的局部需求

- RX-R01：模型输出仅是候选字段；关键字段缺失或有歧义时禁止批准与发布，AI 不能直接发布或更改剂量。
- RX-R02：按 DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED 管理；CANCELLED 为设计状态，转换入口需明确；设备 APPLIED 由 device 单独记录。
- RX-R03：仓号 1–6，数量为正十进制定点数并带单位；任务时间在计划有效区间内，windowEnd 不早于 scheduledAt；保存 IANA 时区。
- RX-R04：已发布快照不可原地覆盖；同一设备和 bindingEpoch 下版本递增，版本写入与下发 outbox 原子提交。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。

## 设备绑定纪元内的计划版本（RX-R-DEVICE-VERSION）

每个 `(deviceId, bindingEpoch)` 的计划快照版本从 1 开始严格递增，新建、变更、暂停、恢复和取消共用序列；切换 planId 不重置。不同绑定纪元独立编号。计划 ID、任务 ID、批次 ID 使用 UUID；版本号分配和计划快照、outbox 在同一事务中提交。重复命令 ID 同内容须幂等，应用后才能确认 APPLIED。


## 2026-12-03 管理端适配

RX-M01（CONST-03/04/05/06/09/10）：多药品计划采用服务端 UUID、十进制字符串、每日时点、起止日期、IANA 时区及人工核对声明。保存、启停与发布均逐次验证 plan.manage；不可变修订保留 actor/source。发布汇总所有启用方案为单一设备快照，防止 REPLACE 覆盖其他方案；同仓不同药品的重叠日期拒绝发布。设备版本按绑定纪元递增，版本、任务、outbox 同事务。


## MyBatis-Plus 持久化约束（CONST-11）

数据库访问遵守 CONST-11；保持现有业务行为、鉴权和事务边界。
