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
- [x] SYS-T07：新增 V2 移除 V1 的 9 个物理外键，并补充 schema 无外键的数据库验收测试源码。
  - 规格：SYS-R07 / CONST-10；负责：数据库迁移、DatabaseSmokeTest；验收：DB-AC01、DB-AC02。迁移与测试源码已修改，本轮未执行。
- [ ] SYS-T08：随关联写入/删除业务实现，通过模块 external 补齐存在性、归属、状态和并发一致性处理。
  - 规格：SYS-R07 / CONST-10；负责：各业务模块应用服务；验收：对应模块关联写入、删除和历史保留场景。
- [x] SYS-T09：补齐账号/登录数据结构与其余业务实体建模基线。
  - 规格：SYS-R08、IDN-R05 至 IDN-R08；负责：identity、数据库迁移；验收：DB-AC03/04、IDN-AC04/05。
  - 完成依据：V3__identity_login_foundation.sql、docs/data-model.md、ADR-009、DatabaseSmokeTest 测试源码；本轮未执行迁移和测试，不表示登录业务已完成。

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

DatabaseSmokeTest 检查必要基础版本 V1、V2、V3 的成功记录，不约束迁移总数；包含旧资料升级和账号约束测试源码。当前数据库迁移与测试均未执行。
