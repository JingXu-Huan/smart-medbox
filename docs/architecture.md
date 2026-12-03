# 架构设计

采用模块化单体，避免在毕业设计初期引入微服务部署和跨服务事务。内部模块是逻辑边界，并非独立服务。

```mermaid
flowchart LR
  web["React 管理端"] <-->|"HTTPS API"| api["Spring Boot 业务 API"]
  box["React + Three.js 虚拟六仓"] <-->|"WebSocket / WSS"| adapter["Spring Boot WebSocket 设备消息适配"]
  future["后续实体设备：接入方式待定"]
  subgraph app["Spring Boot 模块化单体"]
    api --> auth["身份认证 / 监护授权 / 审计"]
    auth --> rx["处方核对 / 计划版本"]
    auth --> biz["库存 / 告警 / 报表"]
    auth --> agent["Agent 编排"]
    rx --> adapter
    adapter --> events["任务 / 事件 / 去重 / 对账"]
    events --> biz
    rx <--> agent
    agent <--> biz
    rx --> repo["数据访问层"]
    events --> repo
    biz --> repo
    auth --> repo
  end
  repo <--> pg[("PostgreSQL")]
  agent <-->|"脱敏数据 / 模型 API"| ai["外部模型服务"]
  biz --> notify["通知适配接口"]
```

历史架构参考（尚未同步新协议）：[FigJam](https://www.figma.com/board/UcXspU7KekkDWIW26lapD1)。

## 模块职责

| 模块 | 负责 | 不承担 |
| --- | --- | --- |
| identity | 账号、对象鉴权、监护授权、代办审计 | 信任客户端传来的角色断言 |
| prescription | 原文引用、提取结果、人工核对、不可变计划版本 | 模型直接发布或改剂量 |
| device | 绑定、凭据、消息解析、计划分发与应用回执 | 把连接在线等同执行成功 |
| event | 任务投影、事件入账、去重、对账、疑似漏药判定 | 将开仓等同确认 |
| inventory | 领用、补药、盘点台账和阈值 | 依靠开盖次数扣库存 |
| report | 相同口径的查询、CSV、待跟进明细 | 多次统计同一任务 |
| agent | 受控工具编排、候选字段、授权查询摘要 | 自由 SQL、自动医疗决策 |
| notification | 通知投递和送达记录 | 将送达当成人工处理完成 |

## 核心链路

原文上传 → 候选字段 → 人工核对 → 版本发布 → outbox → WebSocket → 设备校验与应用 → PLAN_ACK → 到点本地提醒 → 设备事件或人工确认 → inbox → 任务、库存、告警和报表投影。

版本下发与业务闭环是后续实现目标。当前代码仅实现工程入口、只读项目说明及本地模型交互。完整鉴权、事件业务回执与持久化闭环仍待实现和验证。

## 两类前端与数据来源（目标）

虚拟设备端与管理端是独立入口；普通用户与管理者共用管理端，由后端授权结果决定可见和可执行操作。虚拟设备计划及业务数据由后端提供；当前允许固定模拟药品目录。消息以 WebSocket v1 为设计基线，细节差异与数据库影响见 [评估](websocket-database-assessment.md)。既有本地演示及标签页同步不是服务端连接。访问控制采用 RBAC 功能权限与用药人/监护关系、设备绑定的交集，详细边界见 [管理端与设备设计](management-device-design.md)。
