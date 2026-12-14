# Stops A&A Studio on this computer (for example before restoring a backup).
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'studio-env.ps1')
$listen = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $listen) { Write-Host 'Studio is not running.'; return }
$proc = Get-Process -Id $listen.OwningProcess
if ($proc.ProcessName -ne 'node') { throw "Port $Port is used by $($proc.ProcessName), not Studio. Nothing was stopped." }
Stop-Process -Id $proc.Id
Write-Host 'Studio stopped.'
