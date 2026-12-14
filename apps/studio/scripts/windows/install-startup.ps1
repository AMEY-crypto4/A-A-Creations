# Starts Studio automatically when you sign in to Windows: adds an "A&A Studio" shortcut to your Startup
# folder (no admin rights needed). Undo with uninstall-startup.ps1.
$ErrorActionPreference = 'Stop'
$startup = [Environment]::GetFolderPath('Startup')
$link = Join-Path $startup 'A&A Studio.lnk'
$script = Join-Path $PSScriptRoot 'start-studio.ps1'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
$shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.WindowStyle = 7
$shortcut.Description = 'Starts A&A Studio in the background'
$shortcut.Save()
Write-Host "Added $link. Studio will start when you sign in."
