-- Follow-up business state and dispositions; no physical foreign keys or audit logs.
CREATE TABLE follow_up_issue (
    id uuid PRIMARY KEY,
    patient_id uuid NOT NULL,
    source_event_id uuid NOT NULL UNIQUE,
    slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 6),
    level varchar(8) NOT NULL CHECK (level IN ('warn', 'info')),
    title varchar(160) NOT NULL,
    detail varchar(500) NOT NULL,
    revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
    status varchar(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SNOOZED', 'RESOLVED')),
    snoozed_until timestamptz,
    occurred_at timestamptz NOT NULL,
    CHECK ((status = 'SNOOZED') = (snoozed_until IS NOT NULL))
);
CREATE INDEX follow_up_patient_open ON follow_up_issue(patient_id, occurred_at) WHERE status <> 'RESOLVED';

-- Append-only issue dispositions, not confirmations, stock transactions, or audit logs.
CREATE TABLE follow_up_action (
    id uuid PRIMARY KEY,
    issue_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    request_key varchar(128) NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,128}$'),
    action varchar(16) NOT NULL CHECK (action IN ('RESOLVE', 'SNOOZE')),
    expected_revision bigint NOT NULL CHECK (expected_revision >= 0),
    result jsonb NOT NULL,
    source varchar(32) NOT NULL CHECK (source = 'MANAGEMENT'),
    created_at timestamptz NOT NULL,
    UNIQUE (actor_id, request_key)
);

INSERT INTO app_permission(code, description) VALUES ('event.manage', '处理授权对象的关注事项，不代替取药确认');
INSERT INTO role_permission(role_code, permission_code) VALUES ('MANAGER', 'event.manage');
