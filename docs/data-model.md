# 数据模型草案

PostgreSQL 为业务事实来源。首个 Flyway 迁移仅建立用户、监护关系、设备、计划版本、消息 inbox/outbox 和审计基础表，不代表业务已实现。

| 实体 | 主要约束 |
| --- | --- |
| app_user | 合成账号身份；未来密码哈希与会话单独设计 |
| guardianship | 用药人、监护人、状态与撤销时间；不能自我代办 |
| device | 稳定 ID、绑定对象、bindingEpoch、当前版本 |
| plan_version | 每设备、绑定纪元、版本唯一；JSON 快照不可原地覆盖 |
| message_inbox | deviceId + messageId 唯一；原事件、发生与接收时间 |
| message_outbox | 待发送的业务消息，尝试次数与可重试时间 |
| audit_log | actorId、patientId、动作、对象、来源和时间 |

后续迁移再建立 prescription、plan_task、confirmation_revision、inventory_ledger、alert、notification_delivery。确认数量采用 numeric 与显式单位；库存按台账聚合，盘点修正追加记录；同一业务确认只能产生一次领用。

事件与版本持有历史绑定信息，换绑后按发生时的归属审计，不将旧事件写给新用药人。任务实际时间使用 timestamptz，另存计划 IANA 时区，禁止用服务器本地时区推断。
