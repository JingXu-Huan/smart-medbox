# 后端设计

## 当前实现与设计范围

本轮文档基于当前工程骨架。文档中的“已实现”指源码存在；“待实现”指后续设计；勾选开发任务不能代替实际测试证据。当前已有账号密码登录、可撤销会话及不持久化的本地文本候选提取源码；注册/渠道验证、对象授权、计划发布、MQTT 业务连接、入账、库存、报表、正式 Agent 授权查询和通知尚未实现。根包和 bootstrap 的已存在代码也未在本轮执行验证。

## 文档协作

[需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

模块设计在各功能包的 design.md 中维护；本文件管理跨模块依赖、数据归属和事务。

## 模块内基础设施包

按 SYS-R10 / ADR-012，9 个功能模块的持久化、协议、模型客户端等适配统一放在各自 internal.infra，与 application/domain 同级。HTTP Controller 归 internal.infra.web，MQTT 和模型适配归对应 infra 子包；用例端口与策略留在 application/domain，全局安全装配留在 bootstrap.security。目录、Java package/import、同包测试、文档路径和锚点一并迁移，既有外部接口、事务、协议和数据库迁移保持原行为。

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

设备事件的入站 IO 适配可放 event.infra，调用本模块入账用例，再经 device.external 更新设备状态；避免 device 与 event 应用层互相调用。模型编排由 agent 主动调用处方/报表契约，处方发布不回调模型。notification 接收最小业务引用，不反向读取 event 内部实体。

## 数据归属与原子性

关联策略遵守 CONST-10 / SYS-R07：模块之间仅保留 ID 逻辑引用，不创建物理外键。V1 作为历史迁移保持原文，V2 删除其 9 个外键；新库依次执行 V1、V2，已有 V1 的库追加 V2。应用服务经所属模块 external 校验关联对象并处理并发引用、删除/归档与历史保留；当前尚无完整业务写入用例，不宣称这些应用校验已经落地。

V3 按 SYS-R08 / ADR-009 扩展 app_user 并新增 user_login_identifier、user_password_credential、auth_session；旧用户保留资料，不补造登录凭据。账号状态、密码变更与会话签发的并发协调归 identity；现已有 ADR-011 的用户名密码、失败锁定、公共会话与独立 HTTP Bearer 安全链源码；注册、渠道验证、账号安全变更和对象授权仍待实现。跨模块版本/任务、更正、库存和通知的后续实体基线见 [数据模型](../docs/data-model.md#后续业务模型设计)，未定案的业务结构不提前建表。

| 归属 | 当前 V1 表 | 后续结构/边界 |
| --- | --- | --- |
| identity | app_user、guardianship（V1）；登录标识、密码凭据、会话（V3）；角色及权限（V5 迁移源码） | V4 移除历史空 audit_log；ADR-011 账号密码/会话已有源码，注册、渠道验证与监护同意流程待实现 |
| prescription | plan_version | prescription、plan_task、核对记录；逻辑 planId 与版本行 ID 对应关系待定 |
| device | device、message_outbox（V1）；device_binding（V5 迁移源码） | 设备凭据、绑定用例、连接/应用状态、outbox 工作器所需结构待定 |
| event | message_inbox | confirmation_revision、任务执行投影、alert、处理结果与业务幂等约束 |
| inventory | 无 | inventory_ledger、库存对象、余额/阈值 |
| notification | 无 | notification_delivery、任务与尝试记录 |
| report / agent / project | 无 | 首先经公开 DTO 聚合/读写；专用业务投影需要独立设计，执行日志不建表 |

发布计划时，由 prescription 应用服务协调版本与 device.external 的 outbox 入队，加入同一事务。处理入站事实时，由 event 协调 inbox、任务结果、inventory.external 的领用与告警，同事务成功才可进入业务确认。外部发送均在提交后；模型调用放在长数据库事务之外。

日志边界遵守 SYS-R09 / ADR-010：业务记录自身保存操作者、用药人、来源和更正依据；运行、请求、认证、操作和 Agent 执行日志走 SLF4J/Logback 独立日志目录内的 JSON 文件。没有日志仓储、数据库 appender 或日志事务。成功日志在提交后输出；拒绝/回滚记录实际结果，日志故障不回滚业务。V4 只移除空 audit_log，非空时保留记录并明确失败；本轮未执行迁移或启动验证。

日志目录与轮转由 application.yml 配置：MEDBOX_LOG_DIR 默认 ../logs/backend（按 backend 启动目录解析），文件 smart-medbox.log；归档放同目录 archive 子目录，按 UTC 日期/10MB 轮转、保留 14 天、归档上限 512MB，启动时清理。容器固定 /app/logs 并挂载 backend-logs 独立卷，镜像准备非 root 写权限；控制台仅保留副本。详见 [日志部署](../docs/deployment.md#日志)。

## 必须保留的未决事项

| 事项 | 影响 | 实现前动作 |
| --- | --- | --- |
| 事件业务入账确认 | 设备何时可删除本地待同步事件 | WebSocket v1 定义 SERVER_ACK；事务、重放和拒绝处理仍需实现及验证 |
| 账号开通/监护同意/设备凭据 | 业务 API 和 Broker 能否允许访问 | ADR-011 账号密码/会话已有源码未验证；继续定案开通、同意流程、设备凭据和入口限流 |
| 计划逻辑标识、暂停与对账 | 版本/任务关联、暂停/恢复与重连 | 细化状态和迁移，遵守现有 PAUSE 协议 |
| 库存对象与数量策略 | 单位、余额不足、偏差复核与更正 | 确定建模和业务结果再写迁移 |
| 报表统计与导出一致性 | 多入口口径和撤销后的长任务 | 明确分类、分母、时间区间和读取快照 |
| 模型与通知供应商 | 超时、隐私、幂等和重试能力 | 选定适配契约、预算、渠道与记录结构 |

## 设计依据

[产品定义](../PRODUCT.md) · [系统架构](../docs/architecture.md) · [后端边界](../docs/backend.md) · [数据模型](../docs/data-model.md) · [MQTT v0.1](../docs/protocol/mqtt-v0.1.md) · [技术决策](../docs/decisions.md) · [实施路线](../docs/roadmap.md)

## 独立前端与授权边界（SYS-R11/12）

管理端为同一应用按服务端权限呈现的管理/用户视图，仿真设备是独立应用入口。服务端按可信用户身份校验角色动作，再校验患者本人/当前 ACTIVE 监护与设备当前绑定；角色、页面入口或设备 ID 本身都不能授予对象访问权。设备业务数据来自服务端；WebSocket v1 消息和数据库差距见 [影响评估](../docs/websocket-database-assessment.md)，尚未联调。

V5 仅落 RBAC 和历史绑定数据结构；原有用户不自动获得角色。原有 device 当前指针若无可信绑定历史须经独立核验与迁移，未核验之前相关绑定用例默认拒绝。模型和一致性规则详见 [管理端与设备设计](../docs/management-device-design.md)。鉴权、绑定流程和设备数据接口仍未实现。

## 批次核对与设备通信目标（SYS-R14）

用户确认是自报的单药完成状态；批次由服务端提供 UUID 标识，批次全部逐项确认后再记录 double-check。校准测量、库存差异及用户选择保留来源和历史；数据事实、业务入账与授权在应用服务处理。设备可靠业务上行统一进入本地持久队列，服务端按消息 ID 幂等并提交业务事务后 ACK，任务/库存另设业务幂等。计划 APPLIED 必须在设备验证、持久化和切换后产生。设备 JWT 和语音服务端存储/浏览器缓存为目标设计，具体握手、续期与资源访问接口尚未实现。详情见 WebSocket v1 与数据评估。


## 2026-12-03 管理端适配

管理端新接口统一以 /api/v1/patients/{patientId} 为前缀；框架层仅装配认证及错误响应，业务按 prescription/device/event/inventory/report 模块实现并只经 external 协作。技术契约见 ../docs/management-backend-api.md。
