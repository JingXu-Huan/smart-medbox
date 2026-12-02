# 技术决策记录

| 编号 | 决策 | 理由及影响 |
| --- | --- | --- |
| ADR-001 | React + Three.js，Java + Spring Boot，PostgreSQL | 采用用户最终技术选择；不保留Vue、Go或MySQL备选实现 |
| ADR-002 | EMQX + MQTT 5.0 | 替代自建WebSocket设备网关；浏览器WSS、后续实体TLS |
| ADR-003 | 模块化单体 | 在统一事务和授权边界下先验证完整业务 |
| ADR-004 | 六个主题，其他后续规划 | 保持用户指定协议范围；未决业务确认通道明确留空 |
| ADR-005 | 本地演示与业务能力分开 | 骨架可启动，未实现的功能不返回假成功 |
| ADR-006 | 人工核对、来源审计和事件幂等 | 防止识别、重复投递及代办归属错误 |
| ADR-008 | 不使用物理外键，采用 ID 逻辑关联 | 关联完整性由应用服务经模块公开契约维护，历史外键通过后续迁移删除 |

## ADR-007：本地文本提取 AgentLoop

使用 OpenAI 兼容 Chat Completions/function calling，经 submit_medication_plan 受限工具提交候选；修正循环有轮次、时间和响应字节预算。候选结构由 prescription.external 维护，未知字段保留空值，固定人工核对状态。仅 local/loopback 开发入口，无患者记录访问、保存、批准或发布；正式授权查询另行实现，不扩展 MQTT 主题。真实供应商兼容性与提取效果须实际联调后记录。
