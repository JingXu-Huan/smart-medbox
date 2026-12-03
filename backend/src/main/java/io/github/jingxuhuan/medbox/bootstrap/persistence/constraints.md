# bootstrap.persistence：约束

继承 [bootstrap 约束](../constraints.md) 和项目宪法 CONST-11。本包仅负责框架配置及 TypeHandler；不得直接查询业务数据，TypeHandler 使用 JDBC 接口仅供 MyBatis 框架适配。
