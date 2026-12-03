-- V9 adds durable business deduplication & cancellation fence records for management
-- device-binding confirmations (keyed by actor_id + idempotency_key).
-- V1-V8 remain unchanged. No physical foreign keys (CONST-10); this is business
-- deduplication state, not an audit log table (ADR-010).

CREATE TABLE device_binding_confirmation (
    id uuid PRIMARY KEY,
    actor_id uuid NOT NULL,
    idempotency_key varchar(128) NOT NULL CHECK (btrim(idempotency_key) <> ''),
    patient_id uuid NOT NULL,
    request_fingerprint varchar(64)
        CHECK (request_fingerprint IS NULL OR request_fingerprint ~ '^[0-9a-f]{64}$'),
    status varchar(16) NOT NULL
        CHECK (status IN ('PENDING', 'SUCCEEDED', 'REJECTED', 'CANCELLED')),
    binding_id uuid,
    device_id varchar(64)
        CHECK (device_id IS NULL OR device_id ~ '^[A-Za-z0-9_-]{1,64}$'),
    binding_epoch bigint CHECK (binding_epoch IS NULL OR binding_epoch > 0),
    bound_at timestamptz,
    rejection_code varchar(64)
        CHECK (rejection_code IS NULL OR btrim(rejection_code) <> ''),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT device_binding_confirmation_actor_key_unique UNIQUE (actor_id, idempotency_key),
    CONSTRAINT device_binding_confirmation_state_valid CHECK (
        (status = 'SUCCEEDED'
            AND binding_id IS NOT NULL
            AND device_id IS NOT NULL
            AND binding_epoch IS NOT NULL
            AND bound_at IS NOT NULL
            AND rejection_code IS NULL)
        OR (status = 'REJECTED'
            AND binding_id IS NULL
            AND device_id IS NULL
            AND binding_epoch IS NULL
            AND bound_at IS NULL
            AND rejection_code IS NOT NULL)
        OR (status IN ('PENDING', 'CANCELLED')
            AND binding_id IS NULL
            AND device_id IS NULL
            AND binding_epoch IS NULL
            AND bound_at IS NULL
            AND rejection_code IS NULL)
    )
);

CREATE INDEX device_binding_confirmation_created_at
    ON device_binding_confirmation(created_at);

COMMENT ON TABLE device_binding_confirmation IS
    'Durable idempotency and anti-replay cancel fence for management device-binding confirmations.';
