-- Existing migrations and legacy MQTT messages remain unchanged.
-- New device outbox messages use WebSocket envelopes; historical topic rows
-- remain in the table and are not eligible for the WebSocket worker.
ALTER TABLE message_outbox
    ALTER COLUMN topic DROP NOT NULL,
    ALTER COLUMN expires_at DROP NOT NULL,
    ADD COLUMN message_type varchar(40);

ALTER TABLE message_outbox
    ADD CONSTRAINT message_outbox_protocol_shape_valid CHECK (
        (message_type IS NULL AND topic IS NOT NULL)
        OR
        (message_type IS NOT NULL AND topic IS NULL
            AND message_type ~ '^[A-Z][A-Z0-9_]{0,39}$'
            AND (payload ->> 'type') IS NOT DISTINCT FROM message_type
            AND (message_type NOT IN ('PLAN_COMMAND', 'REMIND_COMMAND') OR expires_at IS NOT NULL))
    );

CREATE INDEX outbox_websocket_pending
    ON message_outbox(next_attempt_at)
    WHERE message_type IS NOT NULL AND published_at IS NULL;

COMMENT ON COLUMN message_outbox.message_type IS
    'WebSocket envelope type; NULL marks a historical MQTT topic row, not a WebSocket message.';
COMMENT ON COLUMN message_outbox.published_at IS
    'Transport dispatch timestamp only; it does not prove device application or business acknowledgement.';
