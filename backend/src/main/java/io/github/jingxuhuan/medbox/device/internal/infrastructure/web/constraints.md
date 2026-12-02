# device.infrastructure.web：约束

## 适用与继承

适用于本包及子包。先读 [上级约束](../constraints.md)、[后端 AGENTS.md](../../../../../../../../../../../AGENTS.md)；当前用户要求与适用 AGENTS.md 优先。需求和验收以所属模块为准。

[需求](../../../requirements.md) · [模块设计](../../../design.md) · [模块约束](../../../constraints.md) · [任务](../../../tasks.md#medbox-device-internal-infrastructure-web) · [验收](../../../acceptance.md#medbox-device-internal-infrastructure-web)

## 本包规则

- POST /internal/mqtt/authn 与 /internal/mqtt/authz 当前必须返回 result=deny，不因任意载荷返回 allow。
- 真实凭据/绑定/ACL 完成前保持拒绝；Controller 后续只映射 EMQX 协议，业务校验进入应用用例。
- 设备 ACL 限制自己的主题和方向；拒绝通配符、他人主题及已撤销凭据。
- 不记录密码、令牌、完整客户端凭据；不在 Controller 查询绑定 SQL。

## 变更规则

行为变化先更新需求与验收，再同步设计和任务；不把设计建议当作已有能力。实现任务与测试状态分别记录，未执行的验证不能标为通过。

[本包设计](design.md)
