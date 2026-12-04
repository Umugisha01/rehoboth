[CmdletBinding()]
param(
    [string]$AdminEmail = $env:BOOTSTRAP_ADMIN_EMAIL,
    [string]$AdminName = $(if ($env:BOOTSTRAP_ADMIN_NAME) { $env:BOOTSTRAP_ADMIN_NAME } else { "Rehoboth Administrator" }),
    [string]$FrontendOrigin = $(if ($env:FRONTEND_ORIGIN) { $env:FRONTEND_ORIGIN } else { "http://localhost:5173" }),
    [string]$CookieSecure = $(if ($env:COOKIE_SECURE) { $env:COOKIE_SECURE } else { "false" }),
    [string]$PostgresAdminUser = "postgres"
)

$ErrorActionPreference = "Stop"
$rootDir = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $rootDir ".local\itorerolink-env.ps1"

if (-not (Test-Path -LiteralPath $envFile)) {
    throw "Missing $envFile. Run .\scripts\setup-local-db.ps1 first."
}

. $envFile

$env:FRONTEND_ORIGIN = $FrontendOrigin
$env:COOKIE_SECURE = $CookieSecure

$psqlCommand = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psqlCommand) {
    $standardPsql = Get-ChildItem -Path "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1
    $psqlPath = if ($standardPsql) { $standardPsql.FullName } else { $null }
} else {
    $psqlPath = $psqlCommand.Source
}

$cleanUrl = ($env:DATABASE_URL -split '\?')[0]
if ($psqlPath -and ($cleanUrl -match '^jdbc:postgresql://([^:/]+):(\d+)/(.+)$')) {
    $dbHost = $matches[1]
    $dbPort = $matches[2]
    $dbName = $matches[3]
    $appUser = $env:DATABASE_USERNAME

    $previousPgPassword = $env:PGPASSWORD
    try {
        $env:PGPASSWORD = $env:DATABASE_PASSWORD
        $checkSql = @"
SELECT CASE
    WHEN to_regclass('public.app_users') IS NULL THEN 'EMPTY'
    WHEN EXISTS (
        SELECT 1 FROM pg_tables
        WHERE schemaname = 'public'
          AND NOT has_table_privilege(current_user, format('%I.%I', schemaname, tablename), 'SELECT, INSERT, UPDATE, DELETE')
    ) THEN 'DENIED'
    ELSE 'OK'
END;
"@
        $permStatus = (& $psqlPath -X -h $dbHost -p $dbPort -U $appUser -d $dbName -t -A -c $checkSql 2>$null | Out-String).Trim()
        if ($LASTEXITCODE -eq 0 -and $permStatus -eq "DENIED") {
            Write-Host ""
            Write-Host "Tables exist in '$dbName' but '$appUser' does not have permission on them yet."
            Write-Host "Enter your PostgreSQL '$PostgresAdminUser' password when prompted to grant permissions now..."
            $env:PGPASSWORD = $null
            $grantSql = @"
\set ON_ERROR_STOP on
GRANT USAGE, CREATE ON SCHEMA public TO "$appUser";
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO "$appUser";
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO "$appUser";
DO `$`$
DECLARE r RECORD;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tableowner <> '$appUser' LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO %I', r.tablename, '$appUser');
    END LOOP;
    FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' AND sequenceowner <> '$appUser' LOOP
        EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequencename, '$appUser');
    END LOOP;
END `$`$;
"@
            $localDir = Join-Path $rootDir ".local"
            $tempSql = Join-Path $localDir ("grant-" + [Guid]::NewGuid().ToString("N") + ".sql")
            try {
                [IO.File]::WriteAllText($tempSql, $grantSql, (New-Object System.Text.UTF8Encoding($false)))
                & $psqlPath -X -h $dbHost -p $dbPort -U $PostgresAdminUser -d $dbName -W -v ON_ERROR_STOP=1 -f $tempSql
                if ($LASTEXITCODE -ne 0) {
                    throw "Failed to grant table permissions as '$PostgresAdminUser'."
                }
            } finally {
                if (Test-Path -LiteralPath $tempSql) {
                    Remove-Item -LiteralPath $tempSql -Force
                }
            }
            Write-Host "Permissions fixed for '$appUser'."
        }
    } finally {
        $env:PGPASSWORD = $previousPgPassword
    }
}

if ($AdminEmail -and -not $env:BOOTSTRAP_ADMIN_PASSWORD) {
    $secureAdminPassword = Read-Host "Enter password for admin '$AdminEmail' (minimum 12 characters)" -AsSecureString
    $ptr = [IntPtr]::Zero
    try {
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureAdminPassword)
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        if ($plain.Length -lt 12) {
            throw "Admin password must be at least 12 characters."
        }
        $env:BOOTSTRAP_ADMIN_EMAIL = $AdminEmail
        $env:BOOTSTRAP_ADMIN_PASSWORD = $plain
        $env:BOOTSTRAP_ADMIN_NAME = $AdminName
    } finally {
        if ($ptr -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        }
        if ($secureAdminPassword) {
            $secureAdminPassword.Dispose()
        }
    }
}

$backendDir = Join-Path $rootDir "backend"
Write-Host "Starting Itorero Rehoboth API on http://localhost:8080 using $($env:DATABASE_URL) ..."
Push-Location $backendDir
try {
    mvn spring-boot:run
} finally {
    Pop-Location
}
