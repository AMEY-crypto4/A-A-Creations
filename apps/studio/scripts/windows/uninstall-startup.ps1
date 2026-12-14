# Removes the "A&A Studio" Startup shortcut added by install-startup.ps1.
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'A&A Studio.lnk'
if (Test-Path $link) { Remove-Item $link; Write-Host 'Removed the Startup shortcut.' } else { Write-Host 'There was no Startup shortcut.' }
