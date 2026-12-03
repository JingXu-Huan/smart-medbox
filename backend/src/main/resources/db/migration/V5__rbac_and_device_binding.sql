-- Role and permission references are logical IDs. Authorization and cross-table
-- integrity remain the responsibility of application services.
CREATE TABLE app_role (
    code varchar(40) PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z0-9_]{0,39}$'),
    display_name varchar(80) NOT NULL CHECK (btrim(display_name) <> ''),
    enabled boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app_permission (
    code varchar(80) PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
    description varchar(200) NOT NULL CHECK (btrim(description) <> ''),
    enabled boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE role_permission (
    role_code varchar(40) NOT NULL,
    permission_code varchar(80) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE user_role_assignment (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    role_code varchar(40) NOT NULL,
    granted_by uuid NOT NULL,
    granted_at timestamptz NOT NULL DEFAULT now(),
    revoked_by uuid,
    revoked_at timestamptz,
    CONSTRAINT user_role_assignment_revocation_valid CHECK (
        (revoked_at IS NULL AND revoked_by IS NULL)
        OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revoked_at >= granted_at)
    )
);
CREATE UNIQUE INDEX user_role_assignment_one_active
    ON user_role_assignment(user_id, role_code) WHERE revoked_at IS NULL;
CREATE INDEX user_role_assignment_by_role
    ON user_role_assignment(role_code, user_id) WHERE revoked_at IS NULL;

CREATE TABLE device_binding (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL CHECK (device_id ~ '^[A-Za-z0-9_-]{1,64}$'),
    binding_epoch bigint NOT NULL CHECK (binding_epoch > 0),
    patient_id uuid NOT NULL,
    bound_by uuid NOT NULL,
    bound_at timestamptz NOT NULL DEFAULT now(),
    unbound_by uuid,
    unbound_at timestamptz,
    CONSTRAINT device_binding_epoch_unique UNIQUE (device_id, binding_epoch),
    CONSTRAINT device_binding_unbind_valid CHECK (
        (unbound_at IS NULL AND unbound_by IS NULL)
        OR (unbound_at IS NOT NULL AND unbound_by IS NOT NULL AND unbound_at >= bound_at)
    )
);
CREATE UNIQUE INDEX device_binding_one_active_per_device
    ON device_binding(device_id) WHERE unbound_at IS NULL;
CREATE UNIQUE INDEX device_binding_one_active_per_patient
    ON device_binding(patient_id) WHERE unbound_at IS NULL;
CREATE INDEX device_binding_patient_history ON device_binding(patient_id, bound_at DESC);

-- USER is a functional subset of MANAGER; object-level authorization is separate.
-- Deliberately assign no role to any existing account.
INSERT INTO app_role (code, display_name) VALUES
    ('USER', '普通用户'),
    ('MANAGER', '管理用户');

INSERT INTO app_permission (code, description) VALUES
    ('device.read', '查看授权对象的设备'),
    ('plan.read', '查看授权对象的计划'),
    ('task.read', '查看授权对象的任务'),
    ('event.read', '查看授权对象的记录'),
    ('report.read', '查看授权对象的报表'),
    ('device.bind', '管理授权对象的设备绑定'),
    ('device.manage', '管理授权对象的设备设置'),
    ('plan.manage', '管理并人工核对授权对象的计划'),
    ('guardianship.manage', '发起或撤销有权管理的监护关系');

INSERT INTO role_permission (role_code, permission_code) VALUES
    ('USER', 'device.read'),
    ('USER', 'plan.read'),
    ('USER', 'task.read'),
    ('USER', 'event.read'),
    ('USER', 'report.read'),
    ('MANAGER', 'device.read'),
    ('MANAGER', 'plan.read'),
    ('MANAGER', 'task.read'),
    ('MANAGER', 'event.read'),
    ('MANAGER', 'report.read'),
    ('MANAGER', 'device.bind'),
    ('MANAGER', 'device.manage'),
    ('MANAGER', 'plan.manage'),
    ('MANAGER', 'guardianship.manage');

COMMENT ON TABLE user_role_assignment IS
    'Logical user, role and actor associations. Active assignment alone never grants object access.';
COMMENT ON TABLE device_binding IS
    'Logical device and user associations. Existing device pointers are not backfilled as history.';
