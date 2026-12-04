[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z0-9.-]+$')]
    [string]$HostName = "localhost",

    [ValidateRange(1, 65535)]
    [int]$Port = 5432,

    [ValidatePattern('^[A-Za-z_][A-Za-z0-9_]{0,62}$')]
    [string]$DatabaseName = "itorerolink",

    [ValidatePattern('^[A-Za-z_][A-Za-z0-9_]{0,62}$')]
    [string]$AppUser = "itorerolink_app",

    [ValidatePattern('^[A-Za-z_][A-Za-z0-9_]{0,62}$')]
    [string]$AdminUser = "postgres"
)

$ErrorActionPreference = "Stop"

$psqlCommand = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psqlCommand) {
    $standardPsql = Get-ChildItem -Path "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1
    if (-not $standardPsql) {
        throw "psql was not found. Install PostgreSQL command-line tools or add its bin directory to PATH."
    }
    $psqlPath = $standardPsql.FullName
} else {
    $psqlPath = $psqlCommand.Source
}

$securePassword = Read-Host "Choose a database password for '$AppUser' (minimum 16 characters)" -AsSecureString
$passwordPointer = [IntPtr]::Zero
$temporarySql = $null

try {
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $appPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    if ($appPassword.Length -lt 16) {
        throw "The database password must be at least 16 characters."
    }
    if ($appPassword.Contains("`r") -or $appPassword.Contains("`n") -or $appPassword.Contains([char]0)) {
        throw "The database password cannot contain newline or null characters."
    }

    $sqlPassword = $appPassword.Replace("'", "''")
    $createRoleSql = "SELECT format('CREATE ROLE %I WITH LOGIN PASSWORD %L', '$AppUser', '$sqlPassword') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$AppUser') \gexec"
    $alterRoleSql = "SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', '$AppUser', '$sqlPassword') \gexec"
    $createDatabaseSql = "SELECT format('CREATE DATABASE %I OWNER %I', '$DatabaseName', '$AppUser') WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '$DatabaseName') \gexec"
    $grantDatabaseSql = "SELECT format('GRANT ALL PRIVILEGES ON DATABASE %I TO %I', '$DatabaseName', '$AppUser') \gexec"
    $connectSql = "\connect $DatabaseName"
    $grantSchemaSql = "SELECT format('GRANT USAGE, CREATE ON SCHEMA public TO %I', '$AppUser') \gexec"
    $grantTablesSql = "SELECT format('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO %I', '$AppUser') \gexec"
    $grantSequencesSql = "SELECT format('GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO %I', '$AppUser') \gexec"
    $transferOwnerSql = @"
DO `$`$
DECLARE r RECORD;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tableowner <> '$AppUser' LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO %I', r.tablename, '$AppUser');
    END LOOP;
    FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' AND sequenceowner <> '$AppUser' LOOP
        EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequencename, '$AppUser');
    END LOOP;
END `$`$;
"@
    $sql = @"
\set ON_ERROR_STOP on
$createRoleSql
$alterRoleSql
$createDatabaseSql
$grantDatabaseSql
$connectSql
$grantSchemaSql
$grantTablesSql
$grantSequencesSql
$transferOwnerSql
"@

    $localDirectory = Join-Path (Split-Path -Parent $PSScriptRoot) ".local"
    New-Item -ItemType Directory -Path $localDirectory -Force | Out-Null

    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $directoryAcl = Get-Acl -LiteralPath $localDirectory
    $directoryAcl.SetAccessRuleProtection($true, $false)
    $directoryRule = New-Object System.Security.AccessControl.FileSystemAccessRule(
        $identity,
        "FullControl",
        "ContainerInherit,ObjectInherit",
        "None",
        "Allow"
    )
    $directoryAcl.SetAccessRule($directoryRule)
    Set-Acl -LiteralPath $localDirectory -AclObject $directoryAcl

    $temporarySql = Join-Path $localDirectory ("setup-" + [Guid]::NewGuid().ToString("N") + ".sql")
    $utf8WithoutBom = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($temporarySql, $sql, $utf8WithoutBom)

    Write-Host "Connecting to PostgreSQL at $HostName`:$Port as $AdminUser. Enter the PostgreSQL administrator password when prompted."
    & $psqlPath -X -h $HostName -p $Port -U $AdminUser -d postgres -W -v ON_ERROR_STOP=1 -f $temporarySql
    if ($LASTEXITCODE -ne 0) {
        throw "PostgreSQL setup failed with exit code $LASTEXITCODE. Check the PostgreSQL administrator account and server."
    }

    $passwordBase64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($appPassword))
    $connectionFile = Join-Path $localDirectory "itorerolink-env.ps1"
    $connectionScript = @"
`$env:DATABASE_URL = 'jdbc:postgresql://${HostName}:${Port}/${DatabaseName}?sslmode=disable'
`$env:DATABASE_USERNAME = '$AppUser'
`$env:DATABASE_PASSWORD = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('$passwordBase64'))
"@
    [IO.File]::WriteAllText($connectionFile, $connectionScript, $utf8WithoutBom)

    Write-Host ""
    Write-Host "Database '$DatabaseName' and login '$AppUser' are ready."
    Write-Host "Local connection settings were saved to $connectionFile"
    Write-Host "Load them in the backend PowerShell terminal with:"
    Write-Host "  . .\.local\itorerolink-env.ps1"
    Write-Host "The password is encoded for PowerShell syntax, not encrypted. Keep this file private."
    Write-Host "Do not commit it, share it, or use these local sslmode=disable settings outside your machine."
} finally {
    if ($temporarySql -and (Test-Path -LiteralPath $temporarySql)) {
        Remove-Item -LiteralPath $temporarySql -Force
    }
    if ($passwordPointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
    if ($appPassword) {
        $appPassword = $null
    }
    if ($securePassword) {
        $securePassword.Dispose()
    }
}
