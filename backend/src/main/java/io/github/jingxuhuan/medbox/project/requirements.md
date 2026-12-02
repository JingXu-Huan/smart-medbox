# 工程状态与协议元数据：需求规格

## 范围与当前状态

公开当前工程阶段与六主题模板，给开发与演示入口提供真实能力说明。

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

已有依据：[ProjectQuery.java](external/ProjectQuery.java)、[ProjectInfo.java](external/ProjectInfo.java)、[ProjectQueryService.java](internal/application/ProjectQueryService.java)、[ProjectController.java](internal/infrastructure/web/ProjectController.java)、[ModuleWiringTest.java](../../../../../../../test/java/io/github/jingxuhuan/medbox/ModuleWiringTest.java)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| PRJ-R01 | 骨架说明 | name=smart-medbox、stage=scaffold、businessReady=false，不能把工程入口成功解释为业务已完成。 |
| PRJ-R02 | 公开响应 | 响应只含 name、stage、businessReady、database、protocol、topics，不返回患者、凭据或部署密钥。 |
| PRJ-R03 | 模块边界 | 通过 device.external.DeviceProtocolQuery 获取主题模板，不访问 MqttTopics 或其枚举。 |
| PRJ-R04 | 只读行为 | 查询不写数据库、不连接 Broker、不调用模型；业务健康由 /actuator/health 等单独表达。 |

## medbox.project.internal.domain 的局部需求

- PRJ-R01：name=smart-medbox、stage=scaffold、businessReady=false，不能把工程入口成功解释为业务已完成。
- PRJ-R02：响应只含 name、stage、businessReady、database、protocol、topics，不返回患者、凭据或部署密钥。
- PRJ-R03：通过 device.external.DeviceProtocolQuery 获取主题模板，不访问 MqttTopics 或其枚举。
- PRJ-R04：查询不写数据库、不连接 Broker、不调用模型；业务健康由 /actuator/health 等单独表达。

## medbox.project.internal.infrastructure.web 的局部需求

- PRJ-WEB-R01：GET /api/v1/project 为匿名只读入口。
- PRJ-WEB-R02：Controller 只调用 ProjectQuery.getProject()，不读取设备内部实现或直接拼接主题。
- PRJ-WEB-R03：JSON 返回七个既定字段，不增加数据库连接测试、设备动作或模型调用。
- PRJ-WEB-R04：businessReady 当前为 false，不把 HTTP 200 解释为业务闭环完成。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。
