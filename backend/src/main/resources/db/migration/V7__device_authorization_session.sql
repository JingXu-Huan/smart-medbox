-- Device authorization sessions are separate from user login sessions.
-- References are logical IDs; binding, actor and session checks are enforced
-- by application services in the same transaction as pairing or revocation.
CREATE TABLE device_auth_session (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL CHECK (device_id ~ '^[A-Za-z0-9_-]{1,64}$'),
    binding_epoch bigint NOT NULL CHECK (binding_epoch > 0),
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,
    revoked_by uuid,
    revocation_reason varchar(80),
    CONSTRAINT device_auth_session_revocation_valid CHECK (
        (revoked_at IS NULL AND revoked_by IS NULL AND revocation_reason IS NULL)
        OR (revoked_at IS NOT NULL AND revoked_at >= created_at
            AND revocation_reason IS NOT NULL AND btrim(revocation_reason) <> '')
    )
);

CREATE UNIQUE INDEX device_auth_session_one_active_per_device
    ON device_auth_session(device_id) WHERE revoked_at IS NULL;
CREATE INDEX device_auth_session_binding_history
    ON device_auth_session(device_id, binding_epoch, created_at DESC);

CREATE TABLE device_pairing_code (
    id uuid PRIMARY KEY,
    device_id varchar(64) NOT NULL CHECK (device_id ~ '^[A-Za-z0-9_-]{1,64}$'),
    binding_epoch bigint NOT NULL CHECK (binding_epoch > 0),
    issued_by uuid NOT NULL,
    code_digest varchar(64) NOT NULL UNIQUE CHECK (code_digest ~ '^[0-9a-f]{64}$'),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    session_id uuid,
    revoked_at timestamptz,
    CONSTRAINT device_pairing_code_expiry_valid CHECK (
        expires_at > created_at AND expires_at <= created_at + interval '5 minutes'
    ),
    CONSTRAINT device_pairing_code_consumption_valid CHECK (
        (consumed_at IS NULL AND session_id IS NULL)
        OR (consumed_at IS NOT NULL AND session_id IS NOT NULL
            AND consumed_at >= created_at AND consumed_at < expires_at)
    ),
    CONSTRAINT device_pairing_code_revocation_valid CHECK (
        revoked_at IS NULL OR revoked_at >= created_at
    )
);
CREATE INDEX device_pairing_code_device_expiry
    ON device_pairing_code(device_id, binding_epoch, expires_at DESC)
    WHERE consumed_at IS NULL AND revoked_at IS NULL;

COMMENT ON TABLE device_auth_session IS
    'Revocable logical device authorization session; JWT values are never stored.';
COMMENT ON TABLE device_pairing_code IS
    'Single-use device pairing credentials; store SHA-256 digest, never the raw code.';
