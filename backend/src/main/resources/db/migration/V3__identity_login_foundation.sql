-- Preserve existing business identities without inventing login credentials.
ALTER TABLE app_user
    ADD COLUMN status varchar(16) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN auth_version bigint NOT NULL DEFAULT 1,
    ADD COLUMN updated_at timestamptz,
    ADD COLUMN last_login_at timestamptz,
    ADD COLUMN archived_at timestamptz;

UPDATE app_user SET updated_at = created_at WHERE updated_at IS NULL;

ALTER TABLE app_user
    ALTER COLUMN updated_at SET DEFAULT now(),
    ALTER COLUMN updated_at SET NOT NULL,
    ADD CONSTRAINT app_user_status_valid CHECK (status IN ('ACTIVE', 'DISABLED', 'ARCHIVED')),
    ADD CONSTRAINT app_user_auth_version_positive CHECK (auth_version > 0),
    ADD CONSTRAINT app_user_updated_at_valid CHECK (updated_at >= created_at),
    ADD CONSTRAINT app_user_last_login_at_valid CHECK (last_login_at >= created_at),
    ADD CONSTRAINT app_user_archive_valid CHECK (
        (status = 'ARCHIVED' AND archived_at IS NOT NULL AND archived_at >= created_at)
        OR (status <> 'ARCHIVED' AND archived_at IS NULL)
    );

CREATE TABLE user_login_identifier (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    kind varchar(16) NOT NULL CHECK (kind IN ('USERNAME', 'EMAIL', 'PHONE')),
    normalized_value varchar(320) NOT NULL,
    verified_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT login_identifier_value_unique UNIQUE (kind, normalized_value),
    CONSTRAINT login_identifier_user_kind_unique UNIQUE (user_id, kind),
    CONSTRAINT login_identifier_value_valid CHECK (
        normalized_value = btrim(normalized_value)
        AND normalized_value <> ''
        AND normalized_value !~ '[[:space:]]'
        AND (
            (kind = 'USERNAME' AND normalized_value ~ '^[a-z0-9][a-z0-9._-]{2,63}$')
            OR (kind = 'EMAIL' AND normalized_value = lower(normalized_value)
                AND char_length(normalized_value) BETWEEN 3 AND 254)
            OR (kind = 'PHONE' AND normalized_value ~ '^[+][1-9][0-9]{1,14}$')
        )
    ),
    CONSTRAINT login_identifier_verified_at_valid CHECK (verified_at >= created_at),
    CONSTRAINT login_identifier_updated_at_valid CHECK (updated_at >= created_at)
);

CREATE TABLE user_password_credential (
    user_id uuid PRIMARY KEY,
    password_hash varchar(512) NOT NULL,
    failed_login_attempts integer NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
    locked_until timestamptz,
    password_changed_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    -- This only checks the encoding shape; the application must use an allowed encoder.
    CONSTRAINT password_credential_encoding_valid CHECK (
        password_hash ~ '^\{[A-Za-z0-9@._-]+\}.+$'
        AND password_hash !~* '^\{noop\}'
    ),
    CONSTRAINT password_credential_changed_at_valid CHECK (password_changed_at >= created_at),
    CONSTRAINT password_credential_updated_at_valid CHECK (updated_at >= created_at)
);

CREATE TABLE auth_session (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    token_digest varchar(64) NOT NULL UNIQUE CHECK (token_digest ~ '^[0-9a-f]{64}$'),
    auth_version bigint NOT NULL CHECK (auth_version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    revocation_reason varchar(80),
    CONSTRAINT auth_session_expiry_valid CHECK (expires_at > created_at),
    CONSTRAINT auth_session_last_seen_at_valid CHECK (
        last_seen_at >= created_at AND last_seen_at <= expires_at
    ),
    CONSTRAINT auth_session_revocation_valid CHECK (
        (revoked_at IS NULL AND revocation_reason IS NULL)
        OR (revoked_at IS NOT NULL AND revoked_at >= created_at
            AND revocation_reason IS NOT NULL AND btrim(revocation_reason) <> '')
    )
);
CREATE INDEX auth_session_by_user ON auth_session(user_id, expires_at DESC)
    WHERE revoked_at IS NULL;
CREATE INDEX auth_session_by_expiry ON auth_session(expires_at);

CREATE INDEX active_guardianships_by_guardian ON guardianship(guardian_id, patient_id)
    WHERE status = 'ACTIVE';
CREATE INDEX audit_log_by_patient ON audit_log(patient_id, created_at DESC)
    WHERE patient_id IS NOT NULL;
CREATE INDEX audit_log_by_actor ON audit_log(actor_id, created_at DESC);
CREATE INDEX devices_by_patient ON device(patient_id) WHERE patient_id IS NOT NULL;

COMMENT ON COLUMN app_user.auth_version IS
    'Increment atomically on credential/security changes; authenticate sessions against the current value.';
COMMENT ON TABLE user_login_identifier IS
    'Logical app_user association. EMAIL/PHONE require verification before authentication or recovery.';
COMMENT ON TABLE user_password_credential IS
    'Logical app_user association. Store encoded passwords only; no default credential is provisioned.';
COMMENT ON TABLE auth_session IS
    'Logical app_user association. Store random token digests only; authorization remains application-owned.';
