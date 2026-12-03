# bootstrap.persistence：设计

MyBatisPlusConfiguration 注册 PostgreSQL UUID TypeHandler；ManagementMapperConfiguration 在非 local 环境扫描处方和事件模块持久化 Mapper，设备模块沿用既有扫描。配置不包含业务规则或业务 SQL。
