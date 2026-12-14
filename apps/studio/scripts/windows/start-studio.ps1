# Starts A&A Studio in the background on this computer (http://127.0.0.1:4310 by default), unless it is
# already running. The Startup shortcut (install-startup.ps1) runs this at sign-in.
#   -Open     open Studio in the browser afterwards
#   -Rebuild  rebuild the Studio UI first (after you update the code)
# Output goes to <data folder>\logs\studio.log and studio-error.log.
param([switch]$Open, [switch]$Rebuild)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'studio-env.ps1')
$url = "http://127.0.0.1:$Port"

if (Test-StudioRunning) {
  Write-Host "Studio is already running at $url"
} else {
  $node = (Get-Command node -ErrorAction Stop).Source
  if ($Rebuild -or -not (Test-Path (Join-Path $Repo 'apps\studio\dist\index.html'))) {
    Write-Host 'Building the Studio UI...'
    Push-Location $Repo
    try { & npm.cmd run build -w '@aa/studio' | Out-Host; if ($LASTEXITCODE -ne 0) { throw 'The Studio build failed.' } } finally { Pop-Location }
  }
  $logs = Join-Path $DataDir 'logs'
  New-Item -ItemType Directory -Force -Path $logs | Out-Null
  Start-Process -FilePath $node -ArgumentList 'apps/studio/server/main.ts' -WorkingDirectory $Repo -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'studio.log') -RedirectStandardError (Join-Path $logs 'studio-error.log')
  $deadline = (Get-Date).AddSeconds(30)
  while (-not (Test-StudioRunning)) {
    if ((Get-Date) -gt $deadline) { throw "Studio did not start. See $(Join-Path $logs 'studio-error.log')" }
    Start-Sleep -Milliseconds 500
  }
  Write-Host "Studio is running at $url"
}
if ($Open) { Start-Process $url }
