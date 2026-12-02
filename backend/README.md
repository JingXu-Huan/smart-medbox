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

## 本地文本提取 AgentLoop

[候选数据结构、配置和请求示例](../docs/medication-plan-extraction.md)。仅 local/loopback 开发入口；默认关闭，提取不持久化、不审批发布。本轮已有实现与测试源码，尚未执行检查或真实供应商联调。
