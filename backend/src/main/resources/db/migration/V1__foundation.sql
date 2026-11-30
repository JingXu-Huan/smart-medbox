CREATE TABLE app_user (
    id uuid PRIMARY KEY,
    display_name varchar(80) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guardianship (
    id uuid PRIMARY KEY,
    patient_id uuid NOT NULL REFERENCES app_user(id),
    guardian_id uuid NOT NULL REFERENCES app_user(id),
    status varchar(16) NOT NULL CHECK (status IN ('PENDING', 'ACTIVE', 'REVOKED')),
    granted_at timestamptz,
    revoked_at timestamptz,
    CHECK (patient_id <> guardian_id)
);
CREATE UNIQUE INDEX one_active_guardianship ON guardianship(patient_id, guardian_id) WHERE status = 'ACTIVE';

CREATE TABLE device (
    id varchar(64) PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{1,64}$'),
    patient_id uuid REFERENCES app_user(id),
    binding_epoch bigint NOT NULL DEFAULT 1 CHECK (binding_epoch > 0),
    applied_plan_version bigint,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE plan_version (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL REFERENCES device(id),
    patient_id uuid NOT NULL REFERENCES app_user(id),
    binding_epoch bigint NOT NULL CHECK (binding_epoch > 0),
    version bigint NOT NULL CHECK (version > 0),
    status varchar(24) NOT NULL CHECK (status IN ('DRAFT','PENDING_REVIEW','APPROVED','PUBLISHED','CANCELLED')),
    timezone varchar(80) NOT NULL,
    snapshot jsonb NOT NULL,
    effective_at timestamptz NOT NULL,
    valid_until timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (device_id, binding_epoch, version),
    CHECK (valid_until > effective_at)
);

CREATE TABLE message_inbox (
    id bigserial PRIMARY KEY,
    device_id varchar(64) NOT NULL REFERENCES device(id),
    message_id uuid NOT NULL,
    type varchar(40) NOT NULL,
    payload jsonb NOT NULL,
    occurred_at timestamptz,
    received_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz,
    UNIQUE (device_id, message_id)
);

CREATE TABLE message_outbox (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL REFERENCES device(id),
    topic varchar(160) NOT NULL,
    payload jsonb NOT NULL,
    expires_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);
CREATE INDEX outbox_pending ON message_outbox(next_attempt_at) WHERE published_at IS NULL;

CREATE TABLE audit_log (
    id uuid PRIMARY KEY,
    actor_id uuid NOT NULL REFERENCES app_user(id),
    patient_id uuid REFERENCES app_user(id),
    action varchar(80) NOT NULL,
    target_id varchar(100) NOT NULL,
    source varchar(32) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
