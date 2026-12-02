# 后端开发任务

## 任务执行规则

先读 requirements.md、constraints.md 与 design.md，再执行可独立验收的任务。全局条目管理模块依赖，具体实现子任务以各模块 tasks.md 为准。只有实际落地后勾选任务，测试执行状态单独记录。

## 跨模块推进顺序

- [ ] SYS-T01：确定可信登录身份、监护同意与设备凭据方案。
  - 规格：SYS-R01；负责：identity、device、bootstrap.security；验收：对应模块 acceptance.md。
- [ ] SYS-T02：完成手工核对、不可变计划与事务 outbox 发布。
  - 规格：SYS-R02、SYS-R03；负责：prescription、device；验收：对应模块 acceptance.md。
- [ ] SYS-T03：完成事件关联、双重幂等与库存/告警原子入账。
  - 规格：SYS-R03、SYS-R04；负责：event、inventory；验收：对应模块 acceptance.md。
- [ ] SYS-T04：决策业务入账确认通道后再接入补传删除闭环。
  - 规格：SYS-R03；负责：event、device；验收：对应模块 acceptance.md。
- [ ] SYS-T05：统一报表、CSV、Agent 查询与授权撤销语义。
  - 规格：SYS-R01、SYS-R05；负责：report、agent；验收：对应模块 acceptance.md。
- [ ] SYS-T06：接入受限模型与提交后通知，验证外部失败回退。
  - 规格：SYS-R01、SYS-R06；负责：agent、notification；验收：对应模块 acceptance.md。

## medbox

<a id="medbox"></a>

- [ ] 新业务放入相应模块并补齐模块/目标子包规格。
- [ ] 新模块先确定数据归属、依赖方向与事务协调入口，再接入组件扫描。
- [ ] 增加需要数据库的用例时明确 local 的行为，不能无数据库时返回伪造业务成功。
- [ ] 推送前按规约执行必要装配测试，完整启动/迁移由 CI 验证。

## medbox.bootstrap

<a id="medbox-bootstrap"></a>

- [ ] 引入业务认证前明确 session/token 及可信身份传播方案。
- [ ] 按用例开放最小路径并保持对象权限在应用服务逐次校验。
- [ ] 需要错误/traceId 等通用装配时先补子包 SDD，再实施。
- [ ] 调整安全配置时同步检查现有匿名只读接口与拒绝式回调。

## medbox.bootstrap.security

<a id="medbox-bootstrap-security"></a>

- [ ] 定案业务登录、Broker 回调来源保护与设备凭据方案。
- [ ] 增加认证主体到可信 actor 上下文的映射，应用层逐对象授权。
- [ ] 任何白名单/CSRF 变更同时更新本矩阵及必要安全场景。
- [ ] 保持拒绝式回调，完成绑定/凭据与 ACL 后才实现允许路径。

## 任务验收入口

[需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

新增迁移时同步更新 DatabaseSmokeTest 中迁移数量固定为 1 的假设。
