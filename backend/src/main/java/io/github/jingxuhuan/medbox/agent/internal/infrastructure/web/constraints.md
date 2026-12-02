# 本地提取入口约束

继承 [上级约束](../constraints.md) 及 [项目宪法](../../../../../../../../../../../../constitution.md) CONST-03、CONST-04、CONST-07。

- 只在 local profile 注册，不向默认安全链增加公开允许规则；不通过反向代理对外暴露本地入口。
- 来源以实际 remote address 为准；local 禁用 forwarded headers，不信任伪造的 X-Forwarded-For。
- 只忽略该精确本地路径的 CSRF，拒绝其他方法与远端来源，不放开通配路径。
- 不接受患者/actor 标记，不读取历史患者记录；正式 API 必须另行接入当前对象授权。
- 返回候选，不能批准、发布、持久化或下发；缺失值必须保留人工核对。
- 不返回异常堆栈、请求全文、供应商正文或密钥。

[本包设计](design.md) · [需求](../../../requirements.md) · [任务](../../../tasks.md) · [验收](../../../acceptance.md)
