-- Keep the historical V1 checksum; associations now use logical identifiers.
ALTER TABLE guardianship DROP CONSTRAINT IF EXISTS guardianship_patient_id_fkey;
ALTER TABLE guardianship DROP CONSTRAINT IF EXISTS guardianship_guardian_id_fkey;
ALTER TABLE device DROP CONSTRAINT IF EXISTS device_patient_id_fkey;
ALTER TABLE plan_version DROP CONSTRAINT IF EXISTS plan_version_device_id_fkey;
ALTER TABLE plan_version DROP CONSTRAINT IF EXISTS plan_version_patient_id_fkey;
ALTER TABLE message_inbox DROP CONSTRAINT IF EXISTS message_inbox_device_id_fkey;
ALTER TABLE message_outbox DROP CONSTRAINT IF EXISTS message_outbox_device_id_fkey;
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_actor_id_fkey;
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_patient_id_fkey;
