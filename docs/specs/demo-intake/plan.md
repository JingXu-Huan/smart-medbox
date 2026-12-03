# 实施方案

复用现有 PostgreSQL 和 EMQX 六主题。新增 demo profile、绑定固定安装实例的最小认证、计划与 outbox、入站 inbox 与查询模型。前端保持本地演示独立，新增明确的联网演示控制；设备通过 MQTT，管理端仅调用 HTTP API。
生产默认继续拒绝 MQTT；demo profile 只适用于仓库原有的 loopback Compose 调试入口。正式部署仍需 WSS/TLS、真实授权与密钥生命周期。本切片通过管理端记录查询观察入账，不新定义 MQTT 主题或自动删除设备事件。
