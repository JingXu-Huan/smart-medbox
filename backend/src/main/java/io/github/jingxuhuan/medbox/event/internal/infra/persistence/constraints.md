# 持久化约束

继承 [上级约束](../constraints.md) 和[模块约束](../../../constraints.md)。只能访问本模块拥有的数据，通过 MyBatis-Plus Mapper 参数绑定执行 SQL；不得直接使用 JDBC、跨模块读取私有表或脱离调用方事务。
