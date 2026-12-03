ALTER TABLE message_outbox ADD COLUMN demo_applied_at timestamptz;

CREATE TABLE demo_intake (
    plan_id uuid PRIMARY KEY REFERENCES plan_version(id),
    task_id uuid NOT NULL UNIQUE,
    event_id uuid NOT NULL UNIQUE,
    occurred_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now()
);
