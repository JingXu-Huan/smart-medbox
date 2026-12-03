# bootstrap：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../../../../../../requirements.md) · [模块设计](../../../../../../../../design.md) · [模块约束](../../../../../../../../constraints.md) · [任务](../../../../../../../../tasks.md#medbox-bootstrap) · [验收](../../../../../../../../acceptance.md#medbox-bootstrap)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已存在 security.SecurityConfiguration。bootstrap 负责全局 Spring 配置，业务流程仍由各功能模块承载。

## 设计

[security](security/design.md) 定义 SecurityFilterChain。当前没有统一错误处理、traceId 过滤器、认证主体解析或模型/消息客户端全局装配实现；有真实需求时按子包补充规格。

允许依赖框架及必要的公开契约进行装配；不定义领域模型，不在 @Configuration 中执行入账、发布或扣库存。

日志使用 application.yml 中的 Spring Boot / Logback 文件配置，无新增 Java 日志装配类。MEDBOX_LOG_DIR 指定独立目录，默认从 backend 启动时落在项目 logs/backend，活动文件 smart-medbox.log，archive 中按 UTC 日期/10MB 轮转 gzip，保留 14 天、归档上限 512MB，并保留控制台副本。Docker 镜像预建 /app/logs 并赋予 medbox 用户写权限，Compose 使用独立日志卷；验收为 LOG-AC01、LOG-AC04，本轮未启动验证。
