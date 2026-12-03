-- Management business state only; no physical foreign keys or database audit logs.
CREATE TABLE management_schedule (
    patient_id uuid PRIMARY KEY,
    id uuid NOT NULL UNIQUE,
    timezone varchar(80) NOT NULL,
    revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
    published_revision bigint CHECK (published_revision >= 0 AND published_revision <= revision)
);

CREATE TABLE management_plan_revision (
    plan_id uuid NOT NULL,
    revision bigint NOT NULL CHECK (revision > 0),
    patient_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    source varchar(32) NOT NULL CHECK (source = 'MANAGEMENT_REVIEWED'),
    content jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (plan_id, revision)
);
CREATE INDEX management_plan_patient ON management_plan_revision(patient_id, plan_id, revision DESC);

-- Durable idempotency results, never operational/request logs.
CREATE TABLE management_plan_request (
    actor_id uuid NOT NULL,
    request_key varchar(128) NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,128}$'),
    patient_id uuid NOT NULL,
    fingerprint varchar(64) NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    result jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (actor_id, request_key)
);

ALTER TABLE plan_version ADD COLUMN schedule_id uuid, ADD COLUMN actor_id uuid, ADD COLUMN source varchar(32);

CREATE TABLE plan_task (
    version_id uuid NOT NULL,
    task_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    medication_id uuid NOT NULL,
    slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 6),
    medicine_name varchar(120) NOT NULL,
    quantity numeric(15,6) NOT NULL CHECK (quantity > 0),
    unit varchar(16) NOT NULL,
    scheduled_at timestamptz NOT NULL,
    window_end timestamptz NOT NULL CHECK (window_end >= scheduled_at),
    PRIMARY KEY (version_id, task_id)
);
CREATE INDEX plan_task_patient_time ON plan_task(patient_id, scheduled_at);

CREATE TABLE device_reminder_preference (
    patient_id uuid PRIMARY KEY,
    revision bigint NOT NULL CHECK (revision > 0),
    light_reminder boolean NOT NULL,
    sound_reminder boolean NOT NULL,
    actor_id uuid NOT NULL,
    source varchar(32) NOT NULL CHECK (source = 'MANAGEMENT'),
    updated_at timestamptz NOT NULL
);
