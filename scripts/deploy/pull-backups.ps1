param(
  [string]$BackupRoot,
  [string]$IdentityFile
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $BackupRoot) { $BackupRoot = Join-Path $projectRoot 'storage\backups\online' }
if (-not $IdentityFile) { $IdentityFile = Join-Path $projectRoot '.deployment\ssh\id_ed25519' }
$backupRootPath = [IO.Path]::GetFullPath($BackupRoot)
New-Item -ItemType Directory -Path $backupRootPath -Force | Out-Null
$sshOptions = @('-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UpdateHostKeys=no','-o','ConnectTimeout=10','-i',$IdentityFile)
$remoteFolders = @(& ssh.exe @sshOptions root@112.124.6.232 'ls -1 /var/backups/feiyada')
if ($LASTEXITCODE -ne 0) { throw 'Unable to list server backups.' }
$latest = $remoteFolders | Where-Object { $_ -match '^backup-\d{4}-\d{2}-\d{2}T[\d-]+Z$' } | Sort-Object | Select-Object -Last 1
if (-not $latest) { throw 'No completed server backup is available.' }
$destination = Join-Path $backupRootPath $latest
if (Test-Path -LiteralPath (Join-Path $destination 'manifest.json')) { Write-Output "Already downloaded: $destination"; exit 0 }
$staging = Join-Path $backupRootPath ('.download-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $staging | Out-Null
& scp.exe @sshOptions -r "root@112.124.6.232:/var/backups/feiyada/$latest/." $staging
if ($LASTEXITCODE -ne 0) { throw 'Backup download failed; incomplete files retained in staging.' }
foreach ($file in @('platform.sqlite','uploads.tar.gz','manifest.json')) {
  if (-not (Test-Path -LiteralPath (Join-Path $staging $file))) { throw "Backup is missing $file" }
}
# Check the final absolute targets before moving the complete directory.
$allowedPrefix = $backupRootPath.TrimEnd('\') + '\'
foreach ($target in @($staging,$destination)) {
  if (-not ([IO.Path]::GetFullPath($target)).StartsWith($allowedPrefix,[StringComparison]::OrdinalIgnoreCase)) { throw 'Backup target escaped its configured directory.' }
}
Move-Item -LiteralPath $staging -Destination $destination
Write-Output "Downloaded server backup: $destination"
