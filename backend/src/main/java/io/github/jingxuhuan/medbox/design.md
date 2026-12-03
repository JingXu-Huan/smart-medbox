# medbox 根包：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../../../../../requirements.md) · [模块设计](../../../../../../../design.md) · [模块约束](../../../../../../../constraints.md) · [任务](../../../../../../../tasks.md#medbox) · [验收](../../../../../../../acceptance.md#medbox)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

MedboxApplication 是 Spring Boot 启动入口，组件扫描覆盖本包及子包。根包只保留入口与导航，业务按功能进入独立模块。

## 结构与设计

- [identity](identity/design.md)：提供可信 actor 身份、用药对象授权和代办审计，作为所有业务入口的服务端权限依据。
- [prescription](prescription/design.md)：保存处方来源与候选字段，经人工核对后形成不可变的设备计划版本，并通过事务 outbox 请求下发。
- [device](device/design.md)：管理设备身份、当前/历史绑定、凭据和计划应用状态，封装 MQTT 协议与可靠命令投递。
- [event](event/design.md)：把设备事实和人工确认写成可追溯业务记录，协调去重、任务结果、领用、异常与更正。
- [inventory](inventory/design.md)：基于经过校验的取药确认、补货和盘点修正形成追加台账，提供同口径余额与阈值信息。
- [report](report/design.md)：让页面、CSV 和 Agent 共用经过授权过滤的查询条件、统计口径与任务明细。
- [agent](agent/design.md)：调用外部模型产生待人工核对的候选字段，或经授权白名单工具生成查询摘要。
- [notification](notification/design.md)：接收已提交业务事实的通知请求，按当前授权进行幂等投递和重试，并记录投递结果。
- [project](project/design.md)：公开当前工程阶段与六主题模板，给开发与演示入口提供真实能力说明。

- [bootstrap](bootstrap/design.md)：框架装配。
- [总导航](../../../../../../../README.md)：完整包文档、依赖图、事务/数据归属与未决事项。

当前请求链：HTTP → 模块 infrastructure.web → external 用例 → internal.application → domain/端口。纯技术协议元数据由 device.infrastructure.mqtt 直接实现公开查询接口。

## 配置与生命周期

- [MedboxApplication](MedboxApplication.java) 调用 SpringApplication.run，不做业务初始化写入。
- [默认配置](../../../../../resources/application.yml) 连接 PostgreSQL、启用 Flyway，只暴露 health。
- [local 配置](../../../../../resources/application-local.yml) 排除数据库和 Flyway 自动配置，仅适用于骨架开发。
- [安全配置](bootstrap/security/design.md) 对未列入白名单的请求默认拒绝。
