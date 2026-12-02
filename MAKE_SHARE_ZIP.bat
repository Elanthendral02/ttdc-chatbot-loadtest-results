@echo off
title TTDC load tests - make a zip to send
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js was not found. Install it from https://nodejs.org and run this again. & pause & exit /b 1)
node "_home_builder\build_home.js" || (pause & exit /b 1)
echo.
echo Making the zip (leaves out the large *_messages.csv files)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$r=(Get-Location).Path; $out=Join-Path ([Environment]::GetFolderPath('Desktop')) ('TTDC_LoadTests_'+(Get-Date -f yyyyMMdd_HHmm)+'.zip'); $tmp=Join-Path $env:TEMP ('ttdc_share_'+[guid]::NewGuid()); New-Item -ItemType Directory $tmp | Out-Null; robocopy $r $tmp /E /XF *_messages.csv *.bat /XD _home_builder /NFL /NDL /NJH /NJS | Out-Null; Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $out -Force; Remove-Item $tmp -Recurse -Force; Write-Host ''; Write-Host ('Zip ready on your Desktop: '+$out); Write-Host 'Send it by Google Drive, Teams or email. The receiver unzips it and opens index.html.'"
echo.
pause
