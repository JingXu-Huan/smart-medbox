# 模型适配约束

继承 [上级约束](../constraints.md) 和 [项目宪法](../../../../../../../../../../../../constitution.md) CONST-03、CONST-07、CONST-09。

- base URL、model、key 只来自服务端配置，不接受调用者或模型指定供应商地址。
- 网络供应商必须 HTTPS；HTTP 仅允许配置中的 loopback，供本地模拟服务器使用。URI 不含用户信息、查询或 fragment，禁止重定向转发 Bearer key。
- 启用必须有 key/model；默认禁用。不得记录 source、工具原文、key、供应商响应正文；配置 toString 隐去 key。
- 工具参数只允许 schema 字段；未知值保持 null/[]，不能用补造事实修复校验。
- 保持轮次、调用/总超时、消息数量及接收字节预算，HTTP 错误不得自动无限重试。
- 测试只用合成数据和本地 HTTP 模拟；真实供应商联调单独记录，不把未执行写成通过。

[本包设计](design.md) · [需求](../../../requirements.md) · [任务](../../../tasks.md) · [验收](../../../acceptance.md)
