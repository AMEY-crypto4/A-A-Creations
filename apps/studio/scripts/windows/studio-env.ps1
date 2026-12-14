# Shared by the Studio scripts in this folder: finds the repo, the port and the data folder the same way
# Studio does (environment first, then apps/studio/.env, then the repo .env, then the defaults).
$script:Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path

function Get-StudioSetting([string]$Name, [string]$Default) {
  $fromEnv = [Environment]::GetEnvironmentVariable($Name)
  if ($fromEnv) { return $fromEnv }
  foreach ($file in @((Join-Path $script:Repo 'apps\studio\.env'), (Join-Path $script:Repo '.env'))) {
    if (-not (Test-Path $file)) { continue }
    foreach ($line in Get-Content $file) {
      if ($line -match "^\s*(?:export\s+)?$Name\s*=\s*(.*)$") {
        $value = $Matches[1].Trim()
        if ($value -match '^"(.*)"$' -or $value -match "^'(.*)'$") { $value = $Matches[1] }
        elseif ($value.Contains(' #')) { $value = $value.Substring(0, $value.IndexOf(' #')).Trim() }
        if ($value) { return $value }
      }
    }
  }
  return $Default
}

$script:Port = [int](Get-StudioSetting 'STUDIO_PORT' '4310')
$script:DataDir = Get-StudioSetting 'STUDIO_DATA_DIR' (Join-Path $script:Repo 'studio-data')

function Test-StudioRunning {
  $client = New-Object System.Net.Sockets.TcpClient
  try { $client.Connect('127.0.0.1', $script:Port); return $true } catch { return $false } finally { $client.Close() }
}
