param(
    [string]$ManagerUsername = "local.manager",
    [string]$UserUsername = "local.user",
    [string]$ManagerPassword,
    [string]$UserPassword
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$envFile = Join-Path $repoRoot ".env"

$pgDb = "medbox"
$pgUser = "medbox"
if (Test-Path $envFile) {
    foreach ($line in Get-Content $envFile) {
        if ($line -match '^\s*POSTGRES_DB=(.+)$') { $pgDb = $Matches[1].Trim() }
        if ($line -match '^\s*POSTGRES_USER=(.+)$') { $pgUser = $Matches[1].Trim() }
    }
}

$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
function New-LocalPassword([int]$bytesLen = 15) {
    $b = New-Object byte[] $bytesLen
    $rng.GetBytes($b)
    return [Convert]::ToBase64String($b).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

if (-not $ManagerPassword) { $ManagerPassword = New-LocalPassword }
if (-not $UserPassword) { $UserPassword = New-LocalPassword }

# Escape single quotes for psql -v / SQL literal safety
function ConvertTo-SqlLiteral([string]$value) {
    return "'" + $value.Replace("'", "''") + "'"
}

$mgrUserSql = ConvertTo-SqlLiteral $ManagerUsername.ToLowerInvariant()
$usrUserSql = ConvertTo-SqlLiteral $UserUsername.ToLowerInvariant()
$mgrPassSql = ConvertTo-SqlLiteral $ManagerPassword
$usrPassSql = ConvertTo-SqlLiteral $UserPassword

$sql = @"
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO `$`$
DECLARE
    v_mgr_id uuid;
    v_usr_id uuid;
    v_patient_id uuid;
BEGIN
    -- 1. MANAGER account
    SELECT user_id INTO v_mgr_id
    FROM user_login_identifier
    WHERE kind = 'USERNAME' AND normalized_value = $mgrUserSql;

    IF v_mgr_id IS NULL THEN
        v_mgr_id := gen_random_uuid();
        INSERT INTO app_user (id, display_name, status)
        VALUES (v_mgr_id, 'Local Test Manager', 'ACTIVE');

        INSERT INTO user_login_identifier (id, user_id, kind, normalized_value, verified_at)
        VALUES (gen_random_uuid(), v_mgr_id, 'USERNAME', $mgrUserSql, now());
    ELSE
        UPDATE app_user SET status = 'ACTIVE', archived_at = NULL, updated_at = now()
        WHERE id = v_mgr_id;
    END IF;

    INSERT INTO user_password_credential (user_id, password_hash, failed_login_attempts, locked_until)
    VALUES (v_mgr_id, '{bcrypt}' || crypt($mgrPassSql, gen_salt('bf', 12)), 0, NULL)
    ON CONFLICT (user_id) DO UPDATE
        SET password_hash = EXCLUDED.password_hash,
            failed_login_attempts = 0,
            locked_until = NULL,
            password_changed_at = now(),
            updated_at = now();

    IF NOT EXISTS (
        SELECT 1 FROM user_role_assignment
        WHERE user_id = v_mgr_id AND role_code = 'MANAGER' AND revoked_at IS NULL
    ) THEN
        INSERT INTO user_role_assignment (id, user_id, role_code, granted_by)
        VALUES (gen_random_uuid(), v_mgr_id, 'MANAGER', v_mgr_id);
    END IF;

    -- 2. Read-only USER account
    SELECT user_id INTO v_usr_id
    FROM user_login_identifier
    WHERE kind = 'USERNAME' AND normalized_value = $usrUserSql;

    IF v_usr_id IS NULL THEN
        v_usr_id := gen_random_uuid();
        INSERT INTO app_user (id, display_name, status)
        VALUES (v_usr_id, 'Local ReadOnly User', 'ACTIVE');

        INSERT INTO user_login_identifier (id, user_id, kind, normalized_value, verified_at)
        VALUES (gen_random_uuid(), v_usr_id, 'USERNAME', $usrUserSql, now());
    ELSE
        UPDATE app_user SET status = 'ACTIVE', archived_at = NULL, updated_at = now()
        WHERE id = v_usr_id;
    END IF;

    INSERT INTO user_password_credential (user_id, password_hash, failed_login_attempts, locked_until)
    VALUES (v_usr_id, '{bcrypt}' || crypt($usrPassSql, gen_salt('bf', 12)), 0, NULL)
    ON CONFLICT (user_id) DO UPDATE
        SET password_hash = EXCLUDED.password_hash,
            failed_login_attempts = 0,
            locked_until = NULL,
            password_changed_at = now(),
            updated_at = now();

    IF NOT EXISTS (
        SELECT 1 FROM user_role_assignment
        WHERE user_id = v_usr_id AND role_code = 'USER' AND revoked_at IS NULL
    ) THEN
        INSERT INTO user_role_assignment (id, user_id, role_code, granted_by)
        VALUES (gen_random_uuid(), v_usr_id, 'USER', v_mgr_id);
    END IF;

    -- 3. Ward patient profile (no login credentials) + ACTIVE guardianship
    SELECT g.patient_id INTO v_patient_id
    FROM guardianship g
    JOIN app_user u ON u.id = g.patient_id
    WHERE g.guardian_id = v_mgr_id
      AND g.status = 'ACTIVE'
      AND u.display_name = 'Local Ward Patient'
    LIMIT 1;

    IF v_patient_id IS NULL THEN
        v_patient_id := gen_random_uuid();
        INSERT INTO app_user (id, display_name, status)
        VALUES (v_patient_id, 'Local Ward Patient', 'ACTIVE');

        INSERT INTO guardianship (id, patient_id, guardian_id, status, granted_at)
        VALUES (gen_random_uuid(), v_patient_id, v_mgr_id, 'ACTIVE', now());
    END IF;

    RAISE NOTICE 'Seeded MANAGER=% (%) USER=% (%) WARD_PATIENT=%',
        $mgrUserSql, v_mgr_id, $usrUserSql, v_usr_id, v_patient_id;
END
`$`$;
"@

$sql | docker compose --project-directory $repoRoot exec -T postgres psql -v ON_ERROR_STOP=1 -U $pgUser -d $pgDb
if ($LASTEXITCODE -ne 0) {
    throw "Failed to seed local test accounts (exit code $LASTEXITCODE)."
}

Write-Host ""
Write-Host "Local synthetic test accounts ready (store/copy now; passwords are not persisted in Git):"
Write-Host "  MANAGER : username=$($ManagerUsername.ToLowerInvariant())  password=$ManagerPassword"
Write-Host "  USER    : username=$($UserUsername.ToLowerInvariant())  password=$UserPassword"
