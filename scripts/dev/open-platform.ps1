param(
    [ValidateSet('admin', 'customer')]
    [string]$Target = 'admin',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$adminRoot = Join-Path $projectRoot 'houtaiduan'
$clientRoot = Join-Path $projectRoot 'kehudaun'

if ($Target -eq 'customer') {
    if (-not $NoBrowser) { Start-Process explorer.exe -ArgumentList $clientRoot }
    Write-Output "微信小程序项目：$clientRoot"
    exit 0
}

function Test-ApiReady([string]$Origin) {
    try {
        $health = Invoke-RestMethod -Uri "$Origin/api/health" -TimeoutSec 2
        return ($health.ok -eq $true -and $null -ne $health.wechatConfigured)
    } catch { return $false }
}

function Test-AdminReady([string]$Origin) {
    try {
        $response = Invoke-WebRequest -Uri "$Origin/admin/overview" -TimeoutSec 2
        return ($response.StatusCode -eq 200)
    } catch { return $false }
}

try {
    $nodeCandidates = @('D:\node.exe') + @(Get-Command node.exe -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
    $nodeExecutable = $null
    foreach ($candidatePath in ($nodeCandidates | Select-Object -Unique)) {
        if (-not (Test-Path -LiteralPath $candidatePath)) { continue }
        $versionText = & $candidatePath --version
        if ($LASTEXITCODE -eq 0 -and $versionText -match '^v(\d+)\.') {
            if ([int]$Matches[1] -ge 24) { $nodeExecutable = $candidatePath; break }
        }
    }
    if (-not $nodeExecutable) { throw '未找到 Node.js 24 或更新版本，请安装后重新启动。' }

    $configArgs = @('-p', 'process.env.PORT || 5173')
    $serverArgs = @('server/index.mjs')
    if (Test-Path -LiteralPath (Join-Path $projectRoot '.env')) {
        $configArgs = @('--env-file=.env') + $configArgs
        $serverArgs = @('--env-file=.env') + $serverArgs
    }
    $portOutput = & $nodeExecutable @configArgs
    $platformPort = 0
    if ($LASTEXITCODE -ne 0 -or -not [int]::TryParse(($portOutput | Select-Object -Last 1), [ref]$platformPort) -or $platformPort -lt 1 -or $platformPort -gt 65535) {
        throw 'PORT 配置不正确，请检查 .env。'
    }
    $apiOrigin = "http://127.0.0.1:$platformPort"
    $adminOrigin = 'http://127.0.0.1:5174'
    $logDirectory = Join-Path $projectRoot 'storage\data'
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null

    if (-not (Test-ApiReady $apiOrigin)) {
        if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'node_modules\express'))) {
            throw '后端依赖尚未安装，请先在项目目录运行 npm install。'
        }
        Start-Process -FilePath $nodeExecutable -ArgumentList $serverArgs -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory 'launcher-server.log') -RedirectStandardError (Join-Path $logDirectory 'launcher-server-error.log') | Out-Null
        $deadline = (Get-Date).AddSeconds(30)
        while ((Get-Date) -lt $deadline -and -not (Test-ApiReady $apiOrigin)) { Start-Sleep -Milliseconds 300 }
        if (-not (Test-ApiReady $apiOrigin)) { throw 'API 服务未能启动，请查看 storage\data\launcher-server-error.log。' }
    }

    if (-not (Test-AdminReady $adminOrigin)) {
        $viteEntry = Join-Path $adminRoot 'node_modules\vite\bin\vite.js'
        if (-not (Test-Path -LiteralPath $viteEntry)) { throw '后台依赖尚未安装，请在 houtaiduan 目录运行 npm install。' }
        Start-Process -FilePath $nodeExecutable -ArgumentList @($viteEntry, '--host', '127.0.0.1') -WorkingDirectory $adminRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory 'launcher-admin.log') -RedirectStandardError (Join-Path $logDirectory 'launcher-admin-error.log') | Out-Null
        $deadline = (Get-Date).AddSeconds(30)
        while ((Get-Date) -lt $deadline -and -not (Test-AdminReady $adminOrigin)) { Start-Sleep -Milliseconds 300 }
        if (-not (Test-AdminReady $adminOrigin)) { throw '管理后台未能启动，请查看 storage\data\launcher-admin-error.log。' }
    }

    $pageUrl = "$adminOrigin/admin/overview"
    if (-not $NoBrowser) { Start-Process -FilePath $pageUrl }
    Write-Output "READY $pageUrl"
} catch {
    Write-Host "启动失败：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
