# 后端设计

## 当前实现与设计范围

本轮文档基于当前工程骨架。文档中的“已实现”指源码存在；“待实现”指后续设计；勾选开发任务不能代替实际测试证据。当前登录、计划发布、MQTT 业务连接、入账、库存、报表、正式 Agent 授权查询和通知尚未实现；本轮已增加不持久化的本地文本候选提取。根包和 bootstrap 的已存在代码也未在本轮执行验证。

## 文档协作

[需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

模块设计在各功能包的 design.md 中维护；本文件管理跨模块依赖、数据归属和事务。

## 建议依赖方向

该方向用于后续用例设计，尚未存在的接口须在模块 external SDD 中细化。调用关系不代表已实现的业务能力。

```mermaid
flowchart TD
  project --> device
  prescription --> identity
  prescription --> device
  device --> identity
  event --> identity
  event --> device
  event --> prescription
  event --> inventory
  event --> notification
  inventory --> identity
  notification --> identity
  report --> identity
  report --> prescription
  report --> device
  report --> event
  report --> inventory
  agent --> identity
  agent --> prescription
  agent --> report
```

设备事件的入站 IO 适配可放 event.infrastructure，调用本模块入账用例，再经 device.external 更新设备状态；避免 device 与 event 应用层互相调用。模型编排由 agent 主动调用处方/报表契约，处方发布不回调模型。notification 接收最小业务引用，不反向读取 event 内部实体。

## 数据归属与原子性

关联策略遵守 CONST-10 / SYS-R07：模块之间仅保留 ID 逻辑引用，不创建物理外键。V1 作为历史迁移保持原文，V2 删除其 9 个外键；新库依次执行 V1、V2，已有 V1 的库追加 V2。应用服务经所属模块 external 校验关联对象并处理并发引用、删除/归档与历史保留；当前尚无完整业务写入用例，不宣称这些应用校验已经落地。

V3 按 SYS-R08 / ADR-009 扩展 app_user 并新增 user_login_identifier、user_password_credential、auth_session；旧用户保留资料，不补造登录凭据。账号状态、密码变更与会话签发的并发协调归 identity；目前只有迁移源码，认证用例尚未实现。跨模块历史绑定、版本/任务、更正、库存和通知的后续实体基线见 [数据模型](../docs/data-model.md#后续业务模型设计)，未定案的业务结构不提前建表。

| 归属 | 当前 V1 表 | 后续结构/边界 |
| --- | --- | --- |
| identity | app_user、guardianship、audit_log（V1）；登录标识、密码凭据、会话（V3） | 账号迁移源码已补；认证用例、渠道验证与监护同意流程待实现 |
| prescription | plan_version | prescription、plan_task、核对记录；逻辑 planId 与版本行 ID 对应关系待定 |
| device | device、message_outbox | 历史绑定、设备凭据、连接/应用状态、outbox 工作器所需结构待定 |
| event | message_inbox | confirmation_revision、任务执行投影、alert、处理结果与业务幂等约束 |
| inventory | 无 | inventory_ledger、库存对象、余额/阈值 |
| notification | 无 | notification_delivery、任务与尝试记录 |
| report / agent / project | 无 | 首先经公开 DTO 聚合/读写；专用投影或执行记录需要独立设计 |

发布计划时，由 prescription 应用服务协调版本与 device.external 的 outbox 入队，加入同一事务。处理入站事实时，由 event 协调 inbox、任务结果、inventory.external 的领用与告警，同事务成功才可进入业务确认。外部发送均在提交后；模型调用放在长数据库事务之外。

## 必须保留的未决事项

| 事项 | 影响 | 实现前动作 |
| --- | --- | --- |
| 事件业务入账确认通道 | 设备何时可删除本地待同步事件 | 形成新增主题或鉴权 HTTPS 的决策；当前只保留六主题 |
| 登录落地/监护同意/设备凭据 | 业务 API 和 Broker 能否允许访问 | 按 ADR-009 实现登录与会话；定案同意流程、设备凭据和限流策略 |
| 计划逻辑标识、暂停与对账 | 版本/任务关联、暂停/恢复与重连 | 细化状态和迁移，遵守现有 PAUSE 协议 |
| 库存对象与数量策略 | 单位、余额不足、偏差复核与更正 | 确定建模和业务结果再写迁移 |
| 报表统计与导出一致性 | 多入口口径和撤销后的长任务 | 明确分类、分母、时间区间和读取快照 |
| 模型与通知供应商 | 超时、隐私、幂等和重试能力 | 选定适配契约、预算、渠道与记录结构 |

## 设计依据

[产品定义](../PRODUCT.md) · [系统架构](../docs/architecture.md) · [后端边界](../docs/backend.md) · [数据模型](../docs/data-model.md) · [MQTT v0.1](../docs/protocol/mqtt-v0.1.md) · [技术决策](../docs/decisions.md) · [实施路线](../docs/roadmap.md)
