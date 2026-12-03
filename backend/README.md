# 后端 SDD 开发入口

## 文档职责

SDD 在本项目指 Spec-Driven Development（规格驱动开发）。AI 先读取项目宪法、需求与约束，形成设计，按任务实施，再对照验收记录真实结果。本项目按以下文件约定维护：

| 文件 | 负责内容 |
| --- | --- |
| [constitution.md](../constitution.md) | 全仓项目原则、业务不变量与文档治理 |
| requirements.md | 可观察行为、业务规则、范围和当前能力 |
| design.md | 接口、模型、流程、数据归属、依赖与事务 |
| constraints.md | AI 编码时必须遵守的架构和实现约束 |
| tasks.md | 可执行清单、负责包、规格/验收编号和完成依据 |
| acceptance.md | 给定/当/则场景与真实验证记录 |

文件名是本仓库的组织约定。项目宪法全仓维护一份；需求、设计、约束、任务和验证各自维护，变更时沿引用同步。

## 层级与阅读顺序

模块内部目录统一为 internal/application、internal/domain、internal/infra；技术适配在各模块的 infra 下继续分包。对应源码、同包测试与 SDD 链接保持一致，约定见 SYS-R10 / ADR-012。

- backend 下五份文档定义全局需求、跨模块设计、共用约束、全局任务和验证依据。
- 仓库根 constitution.md 定义各模块共同遵守的原则；模块和包的 constraints.md 细化这些原则。
- 每个业务模块有完整的五份文档，是该功能的维护入口。
- 子包各有 design.md、constraints.md，需求/任务/验收链接到所属模块的对应位置；按包分组的任务和局部验收只维护一份。
- 根启动包和 bootstrap 的需求、任务、验收集中在 backend，对应包维护局部设计与约束。

阅读顺序：适用 AGENTS.md → constitution.md → 全局与祖先 constraints.md → 模块 requirements.md → 目标包 design.md → tasks.md → acceptance.md。

## 全局文档

[项目宪法](../constitution.md) · [需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

[根包设计](src/main/java/io/github/jingxuhuan/medbox/design.md) · [bootstrap](src/main/java/io/github/jingxuhuan/medbox/bootstrap/design.md) · [安全装配](src/main/java/io/github/jingxuhuan/medbox/bootstrap/security/design.md)

## 业务模块导航

| 功能 | 需求 | 设计 | 约束 | 任务 | 验收 |
| --- | --- | --- | --- | --- | --- |
| 身份与监护授权 | [requirements](src/main/java/io/github/jingxuhuan/medbox/identity/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/identity/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/identity/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/identity/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/identity/acceptance.md) |
| 处方核对与计划版本 | [requirements](src/main/java/io/github/jingxuhuan/medbox/prescription/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/prescription/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/prescription/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/prescription/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/prescription/acceptance.md) |
| 设备绑定与通信 | [requirements](src/main/java/io/github/jingxuhuan/medbox/device/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/device/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/device/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/device/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/device/acceptance.md) |
| 事件入账与任务结果 | [requirements](src/main/java/io/github/jingxuhuan/medbox/event/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/event/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/event/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/event/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/event/acceptance.md) |
| 库存与领用台账 | [requirements](src/main/java/io/github/jingxuhuan/medbox/inventory/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/inventory/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/inventory/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/inventory/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/inventory/acceptance.md) |
| 统一授权查询与报表 | [requirements](src/main/java/io/github/jingxuhuan/medbox/report/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/report/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/report/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/report/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/report/acceptance.md) |
| 受控模型与工具编排 | [requirements](src/main/java/io/github/jingxuhuan/medbox/agent/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/agent/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/agent/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/agent/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/agent/acceptance.md) |
| 通知投递 | [requirements](src/main/java/io/github/jingxuhuan/medbox/notification/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/notification/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/notification/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/notification/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/notification/acceptance.md) |
| 工程状态与协议元数据 | [requirements](src/main/java/io/github/jingxuhuan/medbox/project/requirements.md) | [design](src/main/java/io/github/jingxuhuan/medbox/project/design.md) | [constraints](src/main/java/io/github/jingxuhuan/medbox/project/constraints.md) | [tasks](src/main/java/io/github/jingxuhuan/medbox/project/tasks.md) | [acceptance](src/main/java/io/github/jingxuhuan/medbox/project/acceptance.md) |

## AI 开发流程

1. 读取现有代码、适用规约与项目宪法，定位相关 CONST 条款、需求编号、目标包与当前任务；已有能力和待实现设计分开。
2. 变更行为先同步 requirements.md、acceptance.md；接口、模型、事务与依赖变化写入 design.md，编码边界写 constraints.md。
3. 在 tasks.md 维护可独立执行的任务、需求/验收编号、责任包和依赖；未决事项只阻塞与之相关的工作。
4. 实现后记录具体路径，再勾选实现任务；准备推送/PR 时按规约集中做一次必要检查和测试。
5. 验证结果写真实命令/CI 链接、环境、预期、实际和时间；未执行保持未执行，完整检查交给 CI。

## 证据与维护

当前骨架状态、数据/协议未决项分别见 requirements/design。已有测试代码不代表已通过，本轮文档调整不执行构建或业务测试。

新增模块建立五份文档，新增子包建立 design.md 与 constraints.md，并把局部任务/验收放进所属模块文档。测试目录引用对应生产包规格，不复制行为定义。

[后端边界](../docs/backend.md) · [六主题协议](../docs/protocol/mqtt-v0.1.md) · [验收基线](../docs/acceptance.md)

## 账号密码登录与会话

本轮已有实现源码，未执行格式化、构建、测试或迁移。使用默认数据库配置（非 local）时，Flyway 会按版本执行当前仓库中的迁移；V1–V7 及 V4 的历史日志保护见[数据库迁移说明](../docs/deployment.md#数据库迁移)。账号密码登录源码定义三个接口：

| 方法/路径 | 输入/输出 |
| --- | --- |
| POST /api/v1/auth/login/password | JSON 仅接受 username/password；成功返回 accessToken、tokenType=Bearer、expiresAt、actorId |
| GET /api/v1/auth/me | Authorization: Bearer <accessToken>；返回 actorId、sessionId、displayName |
| POST /api/v1/auth/logout | 同一 Bearer 头；撤销当前会话，返回 204 |

登录请求示例（合成字段，不是预置账号）：

```json
{"username":"your.username","password":"your-password"}
```

不会自动开通已有资料账号或生成默认密码。需要已有 USERNAME 登录标识与带 {bcrypt} 前缀的密码凭据；账号开通/注册/改密不在本轮，后续开通用例应使用 accountPasswordEncoder 生成成本 12 的编码，不在 SQL/日志中保存明文。连续 5 次密码错误锁定 15 分钟，成功清零；会话绝对过期 12 小时，数据库仅保存随机令牌的 SHA-256 摘要。客户端显式发送 Bearer，不通过 cookie/query 认证。

local profile 仍是无数据库文本提取配置，不装配认证端点。对象/监护授权、渠道验证/找回、入口限流与过期会话清理尚待后续实现。扩展方式：新增 LoginCommand 实现和 LoginStrategy Bean，再增加该方式的协议映射；公共签发/认证/撤销无需增加 switch。详见 [身份模块设计](src/main/java/io/github/jingxuhuan/medbox/identity/design.md) / ADR-011。

## 本地文本提取 AgentLoop

[候选数据结构、配置和请求示例](../docs/medication-plan-extraction.md)。仅 local/loopback 开发入口；默认关闭，提取不持久化、不审批发布。本轮已有实现与测试源码，尚未执行检查或真实供应商联调。

## V7 设备授权迁移

[V7__device_authorization_session.sql](src/main/resources/db/migration/V7__device_authorization_session.sql) 追加 `device_auth_session` 和 `device_pairing_code` 两张表，分别记录可撤销设备会话与一次性配对码摘要；字段、约束及应用层事务责任见[数据模型](../docs/data-model.md#v7设备授权会话与配对码迁移源码未执行)。V7 不生成账号、会话、配对码或 JWT，也不自动开放设备接口。迁移源码已存在；数据库迁移、设备 JWT 鉴权、续期、配对和相关验证均尚未执行。


## 新版管理端接口源码

新增患者计划、提醒偏好、关注事项与今日/图表/库存可用状态接口及 V10/V11 迁移。保存/入队不等于设备执行，确认/库存链路尚未接入；当前前端仍需替换演示状态。完整契约、错误和验证状态见 [管理端后端对接](../docs/management-backend-api.md)。本轮未格式化、编译、测试或执行迁移。
