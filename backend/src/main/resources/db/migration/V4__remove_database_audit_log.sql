-- Flyway executes this PostgreSQL migration transactionally.
-- Lock before inspecting rows so a concurrent writer cannot race the empty-table check.
LOCK TABLE audit_log IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM audit_log LIMIT 1) THEN
        RAISE EXCEPTION USING
            MESSAGE = 'LEGACY_AUDIT_LOG_NOT_EMPTY',
            HINT = 'Export and verify legacy audit_log records, then explicitly clear them before retrying V4.';
    END IF;
END;
$$;

-- Associated indexes are removed with the empty table; no CASCADE is used.
DROP TABLE audit_log;
