# prescription.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-prescription-internal-domain) · [验收](../../acceptance.md#medbox-prescription-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前 CandidatePlanPolicy 已实现候选的来源、数量、时间、日期、仓位检查和缺失项判定；下表中的完整处方/发布聚合仍是后续设计。

业务依据：[模块规格](../../requirements.md) RX-R01 至 RX-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| Prescription / CandidateFields | 来源引用、提取候选与人工修改；人工核对记录与候选来源分开。 |
| PlanVersion | 聚合；deviceId、patientId、bindingEpoch、version、status、有效期、时区和快照。 |
| PlanTask / Quantity | 任务定义、仓号、数量单位、scheduledAt、windowEnd。 |
| ReviewPolicy / PublicationPolicy | 核对门槛、状态转换与发布约束。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- PlanVersionRepository：保存新版本及读取历史快照。
- PrescriptionRepository：保存来源引用与核对记录。
- 版本分配/并发控制端口：按设备与纪元防止并发版本冲突。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。


## 本轮源码责任

ManagementSchedulePolicy 实现本轮计划字段校验、虚拟剂型限制与 DST 不存在/歧义时刻拒绝；不依赖框架或 external DTO。
