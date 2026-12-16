[CmdletBinding(DefaultParameterSetName = 'Dump')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Dump')]
    [ValidatePattern('^[A-Za-z0-9_-]+$')]
    [string]$SourceService,

    [Parameter(Mandatory, ParameterSetName = 'Restore')]
    [ValidatePattern('^qa_[a-z0-9_]+$')]
    [string]$QaDatabase,

    [Parameter(Mandatory, ParameterSetName = 'Restore')]
    [ValidateRange(1, 65535)]
    [int]$QaPort,

    [Parameter(Mandatory, ParameterSetName = 'Restore')]
    [ValidatePattern('^[A-Za-z0-9_]+$')]
    [string]$QaUser,

    [Parameter(Mandatory)]
    [string]$Archive,

    [string]$PostgresBin
)

$ErrorActionPreference = 'Stop'
$archivePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archive)
$restore = if ($PostgresBin) { Join-Path $PostgresBin 'pg_restore.exe' } else { 'pg_restore.exe' }

if ($PSCmdlet.ParameterSetName -eq 'Dump') {
    if (Test-Path -LiteralPath $archivePath) { throw 'Choose a new archive path.' }
    $dump = if ($PostgresBin) { Join-Path $PostgresBin 'pg_dump.exe' } else { 'pg_dump.exe' }
    $previousPgOptions = $env:PGOPTIONS
    $temporaryArchive = "$archivePath.$([guid]::NewGuid().ToString('N')).partial"
    try {
        $env:PGOPTIONS = "$previousPgOptions -c default_transaction_read_only=on".Trim()
        & $dump "--dbname=service=$SourceService" --schema=public --format=custom "--file=$temporaryArchive"
        if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed.' }
        & $restore --list $temporaryArchive | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'pg_restore could not read the archive.' }
        [IO.File]::Move($temporaryArchive, $archivePath)
        Get-FileHash -Algorithm SHA256 -LiteralPath $archivePath
    } finally {
        $env:PGOPTIONS = $previousPgOptions
        if (Test-Path -LiteralPath $temporaryArchive -PathType Leaf) { Remove-Item -LiteralPath $temporaryArchive }
    }
    return
}

if (!(Test-Path -LiteralPath $archivePath -PathType Leaf)) { throw 'Archive file is missing.' }
$psql = if ($PostgresBin) { Join-Path $PostgresBin 'psql.exe' } else { 'psql.exe' }
$local = "host=127.0.0.1 hostaddr=127.0.0.1 port=$QaPort dbname=$QaDatabase user=$QaUser"
$preflight = @'
SELECT current_database() || '|' || host(inet_server_addr()) || '|' || inet_server_port() ||
       '|' || (to_regclass('auth.users') IS NOT NULL)::text || '|' || count(*)
FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f');
'@
$result = & $psql -X -A -t -v ON_ERROR_STOP=1 "--dbname=$local" -c $preflight
if ($LASTEXITCODE -ne 0 -or $result -ne "$QaDatabase|127.0.0.1|$QaPort|true|0") {
    throw 'Restore requires an empty public schema and auth.users in the intended QA database.'
}
& $restore --list $archivePath | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'pg_restore could not read the archive.' }
& $restore "--dbname=$local" --schema=public --exit-on-error --single-transaction --no-owner --no-privileges $archivePath
if ($LASTEXITCODE -ne 0) { throw 'QA restore failed.' }

$checks = Join-Path $PSScriptRoot 'DATABASE_ACCEPTANCE_CHECKS.sql'
& $psql -X -v ON_ERROR_STOP=1 "--dbname=$local" -f $checks
if ($LASTEXITCODE -ne 0) { throw 'QA verification query failed.' }
