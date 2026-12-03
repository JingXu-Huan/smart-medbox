# 工程状态与协议元数据：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| PRJ-AC01 | 精确契约 | 匿名 GET /api/v1/project | 返回七个既定字段，businessReady 为 false，主题恰好六个。 |
| PRJ-AC02 | 边界装配 | 在 local profile 启动后查询项目说明 | 通过公开接口注入设备元数据，无数据库依赖。 |
| PRJ-AC03 | 无业务副作用 | 重复请求项目说明 | 不产生计划、设备动作、消息或库存记录。 |

证据与测试状态：ModuleWiringTest 覆盖 HTTP 字段、六主题与装配；存在测试代码不表示已通过，本轮未执行。

## medbox.project.external

<a id="medbox-project-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- ProjectQuery.getProject() 返回七字段 ProjectInfo，businessReady 当前为 false。

[应用实现](internal/application/design.md) · [技术适配](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.project.internal

<a id="medbox-project-internal"></a>

- 模块 PRJ-AC01 至 PRJ-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.project.internal.application

<a id="medbox-project-internal-application"></a>

- PRJ-AC01：返回七个既定字段，businessReady 为 false，主题恰好六个。
- PRJ-AC02：通过公开接口注入设备元数据，无数据库依赖。
- PRJ-AC03：不产生计划、设备动作、消息或库存记录。

ModuleWiringTest 覆盖 HTTP 字段、六主题与装配；存在测试代码不表示已通过，本轮未执行。

[领域模型](internal/domain/design.md) · [端口实现](internal/infrastructure/design.md) · [分层协作](internal/design.md)

## medbox.project.internal.domain

<a id="medbox-project-internal-domain"></a>

- 返回七个既定字段，businessReady 为 false，主题恰好六个。
- 通过公开接口注入设备元数据，无数据库依赖。
- 不产生计划、设备动作、消息或库存记录。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.project.internal.infrastructure

<a id="medbox-project-internal-infrastructure"></a>

- DeviceProtocolQuery 装配失败应暴露为配置/启动问题，不返回伪造主题。
- 不得通过对外字段泄漏密钥、异常堆栈或未实现能力。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。ModuleWiringTest 覆盖 HTTP 字段、六主题与装配；存在测试代码不表示已通过，本轮未执行。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## medbox.project.internal.infrastructure.web

<a id="medbox-project-internal-infrastructure-web"></a>

- PRJ-WEB-AC01：匿名 GET 返回上述七字段与恰好六主题。
- PRJ-WEB-AC02：local profile 无数据库时仍可读取元数据。
- PRJ-WEB-AC03：重复查询不产生任何持久化或设备动作。

对应 [ModuleWiringTest](../../../../../../../test/java/io/github/jingxuhuan/medbox/ModuleWiringTest.java)已存在，本轮未执行。

[模块规格](requirements.md) · [DTO 与用例](external/design.md) · [父包](internal/infrastructure/design.md)

## 当前验证状态

ModuleWiringTest 覆盖 HTTP 字段、六主题与装配；存在测试代码不表示已通过，本轮未执行。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。
