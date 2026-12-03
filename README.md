# 智能药盒虚拟仿真系统

面向居家老年用药人与授权监护人的毕业设计。以六仓 Web3D 药盒验证处方核对、计划发布、设备执行、取药确认及异常追溯。

当前包含 **工程骨架、协议 v0.1 与本地文本候选提取原型**：六仓交互演示、只读项目 API、可配置 OpenAI 兼容供应商的 AgentLoop、模块边界、数据库迁移、容器配置和 CI。Agent 提取仅返回待人工核对候选；真实供应商联调尚未验证。账号密码登录与会话已有源码但尚未验证；对象授权、计划发布、WebSocket 服务端业务连接、离线补传、库存报表和正式 Agent 授权查询仍待实现；演示操作不写入医疗或业务记录。

数据库迁移源码目前包括 V1–V7：V3 补账号和会话基础，V5 增加角色权限与绑定历史，V6 调整 WebSocket 发件箱，V7 增加设备授权会话和一次性配对码摘要。账号密码登录与会话已有源码，但尚未运行验证；V7 不等于设备认证已实现。[数据模型及 V7 结构](docs/data-model.md#v7设备授权会话与配对码迁移源码未执行) · [数据库迁移说明](docs/deployment.md#数据库迁移)。本轮未执行迁移或测试。

日志统一写入独立目录的 JSON 文件，控制台保留副本，不入业务数据库；V4 仅安全移除历史空 audit_log，非空时保留记录并停止升级。业务记录自身保留操作者/来源，配置和迁移尚未运行验证，见 [日志与部署](docs/deployment.md#日志)。

## 技术栈

| 层次 | 技术 |
| --- | --- |
| Web 前端 | React、TypeScript、Vite |
| 3D 仿真 | Three.js |
| 业务后端 | Java 21、Spring Boot |
| 虚拟设备协议 | Spring Boot WebSocket；生产环境 WSS |
| 后续实体设备 | 接入方式待定 |
| 数据库 | PostgreSQL |
| AI | 后端调用外部模型 API |
| 部署 | Docker Compose |

## 本地启动

前端（Node.js 24）：

```powershell
cd frontend
npm ci
npm run dev
```

打开 http://localhost:5173 。直接点击3D仓盖开合，点击盒上四键切换仓位、确认和返回，拖动旋转、滚轮缩放。六个仓盖独立操作，彩屏与灯光同步反馈；默认仅本地演示，不会自动连接MQTT。键盘1至6选仓、空格开合、上下键切换、Enter确认、Escape返回。

后端（JDK 21，Maven Wrapper）：

```powershell
cd backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"
```

`local` 为无数据库骨架配置。访问 http://localhost:8080/api/v1/project 或 `/actuator/health`。启动持久化环境参见 [部署说明](docs/deployment.md)。

## 文档入口

- [项目宪法与 SDD 原则](constitution.md)
- [产品定义](PRODUCT.md) · [产品设计要求](docs/product-design.md)
- [架构](docs/architecture.md) · [技术决策](docs/decisions.md)
- [前端约束](docs/frontend.md) · [后端约束](docs/backend.md)
- [后端 SDD 开发导航与各包规格](backend/README.md)
- [用药计划提取 AgentLoop、数据结构与配置](docs/medication-plan-extraction.md)
- [六个 MQTT 主题及消息契约](docs/protocol/mqtt-v0.1.md)
- [数据设计](docs/data-model.md) · [验证计划](docs/acceptance.md)
- [开发路线](docs/roadmap.md) · [部署](docs/deployment.md)
- [项目约束](AGENTS.md) · [贡献](CONTRIBUTING.md)

首版 FE-01 至 FE-07 为计划范围，验收数值均为目标。仿真页面保持运行时才评估离线调度；浏览器关闭、休眠、后台限频及实体硬件性能均不在仿真保证范围内。开仓动作、人工取药确认与实际服药是不同概念。

产品概念图由项目发起者提供，仅作为设计参考。原始课程文件及个人信息不进入公开仓库。项目代码采用 MIT，第三方组件遵守各自许可证。

管理端目前仅支持关联当前浏览器页面内的虚拟药盒，以及选仓、开合和配置演示药物；最后一个演示页面关闭后状态丢失。它没有接入账号、真实绑定、设备在线状态或远程命令，演示操作不生成业务记录。管理端地址为 `/admin`，3D 仿真端仍为 `/`，两者是独立入口。同一浏览器同源页面同时打开时通过浏览器本地通道同步演示状态；它不是远程设备连接。

### 两端和权限的新目标

虚拟设备端与管理端是独立入口；普通用户使用管理端的权限子集。目标是设备业务数据由后端提供，权限由后端同时校验角色与数据归属。[设计与迁移说明](docs/management-device-design.md)。当前 `/`、`/admin` 仍是本地演示，尚未接入这些能力；虚拟设备协议与数据库差距见 [WebSocket 数据库影响评估](docs/websocket-database-assessment.md)。V5–V7 为数据库迁移源码，尚未执行验证。
