-- V8 adds device metadata columns, box-initiated QR pairing sessions, and
-- short-lived single-use WebSocket handshake tickets.
-- V1-V7 remain unchanged. All cross-table references are logical IDs (CONST-10);
-- raw pairing tokens, short codes, claim tokens, and WS tickets are never stored.

ALTER TABLE device
    ADD COLUMN device_kind varchar(16)
        CHECK (device_kind IS NULL OR device_kind IN ('VIRTUAL', 'HARDWARE')),
    ADD COLUMN device_model varchar(32)
        CHECK (device_model IS NULL OR btrim(device_model) <> ''),
    ADD COLUMN slot_count smallint NOT NULL DEFAULT 6
        CHECK (slot_count = 6),
    ADD COLUMN device_fingerprint varchar(16)
        CHECK (device_fingerprint IS NULL OR device_fingerprint ~ '^[0-9A-F]{8}$'),
    ADD COLUMN status varchar(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'DISABLED'));

CREATE TABLE device_pairing_session (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL CHECK (device_id ~ '^[A-Za-z0-9_-]{1,64}$'),
    device_kind varchar(16) NOT NULL CHECK (device_kind IN ('VIRTUAL', 'HARDWARE')),
    device_model varchar(32) NOT NULL CHECK (btrim(device_model) <> ''),
    slot_count smallint NOT NULL DEFAULT 6 CHECK (slot_count = 6),
    device_fingerprint varchar(16) NOT NULL CHECK (device_fingerprint ~ '^[0-9A-F]{8}$'),
    pairing_token_digest varchar(64) NOT NULL UNIQUE CHECK (pairing_token_digest ~ '^[0-9a-f]{64}$'),
    short_code_digest varchar(64) NOT NULL UNIQUE CHECK (short_code_digest ~ '^[0-9a-f]{64}$'),
    claim_token_digest varchar(64) NOT NULL UNIQUE CHECK (claim_token_digest ~ '^[0-9a-f]{64}$'),
    status varchar(16) NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'CLAIMED', 'EXPIRED', 'CANCELLED')),
    target_patient_id uuid,
    confirmed_by uuid,
    confirm_idempotency_key varchar(128)
        CHECK (confirm_idempotency_key IS NULL OR btrim(confirm_idempotency_key) <> ''),
    confirmed_binding_id uuid,
    confirmed_epoch bigint CHECK (confirmed_epoch IS NULL OR confirmed_epoch > 0),
    claimed_session_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    confirmed_at timestamptz,
    claim_expires_at timestamptz,
    claimed_at timestamptz,
    CONSTRAINT device_pairing_session_expiry_valid CHECK (
        expires_at > created_at AND expires_at <= created_at + interval '180 seconds'
    ),
    CONSTRAINT device_pairing_session_lifecycle_valid CHECK (
        (status IN ('PENDING', 'EXPIRED', 'CANCELLED')
            AND target_patient_id IS NULL
            AND confirmed_by IS NULL
            AND confirm_idempotency_key IS NULL
            AND confirmed_binding_id IS NULL
            AND confirmed_epoch IS NULL
            AND confirmed_at IS NULL
            AND claim_expires_at IS NULL
            AND claimed_at IS NULL
            AND claimed_session_id IS NULL)
        OR (status = 'CONFIRMED'
            AND target_patient_id IS NOT NULL
            AND confirmed_by IS NOT NULL
            AND confirm_idempotency_key IS NOT NULL
            AND confirmed_binding_id IS NOT NULL
            AND confirmed_epoch IS NOT NULL
            AND confirmed_at IS NOT NULL
            AND confirmed_at >= created_at
            AND claim_expires_at IS NOT NULL
            AND claim_expires_at > confirmed_at
            AND claimed_at IS NULL
            AND claimed_session_id IS NULL)
        OR (status = 'CLAIMED'
            AND target_patient_id IS NOT NULL
            AND confirmed_by IS NOT NULL
            AND confirm_idempotency_key IS NOT NULL
            AND confirmed_binding_id IS NOT NULL
            AND confirmed_epoch IS NOT NULL
            AND confirmed_at IS NOT NULL
            AND confirmed_at >= created_at
            AND claim_expires_at IS NOT NULL
            AND claim_expires_at > confirmed_at
            AND claimed_at IS NOT NULL
            AND claimed_at >= confirmed_at
            AND claimed_session_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX device_pairing_session_one_pending_per_device
    ON device_pairing_session(device_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX device_pairing_session_confirm_idempotency
    ON device_pairing_session(confirmed_by, confirm_idempotency_key)
    WHERE confirm_idempotency_key IS NOT NULL;
CREATE INDEX device_pairing_session_pending_expiry
    ON device_pairing_session(expires_at) WHERE status = 'PENDING';

CREATE TABLE device_ws_ticket (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL CHECK (device_id ~ '^[A-Za-z0-9_-]{1,64}$'),
    session_id uuid NOT NULL,
    binding_epoch bigint NOT NULL CHECK (binding_epoch > 0),
    ticket_digest varchar(64) NOT NULL UNIQUE CHECK (ticket_digest ~ '^[0-9a-f]{64}$'),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    CONSTRAINT device_ws_ticket_expiry_valid CHECK (
        expires_at > created_at AND expires_at <= created_at + interval '60 seconds'
    ),
    CONSTRAINT device_ws_ticket_consumption_valid CHECK (
        consumed_at IS NULL OR (consumed_at >= created_at AND consumed_at <= expires_at)
    )
);

CREATE INDEX device_ws_ticket_active
    ON device_ws_ticket(device_id, expires_at DESC) WHERE consumed_at IS NULL;

COMMENT ON TABLE device_pairing_session IS
    'Box-initiated 180s QR pairing sessions; stores SHA-256 digests only and supports bounded serial claim retries.';
COMMENT ON TABLE device_ws_ticket IS
    'Single-use 30s WebSocket handshake tickets issued from verified device JWTs; stores SHA-256 digest only.';
