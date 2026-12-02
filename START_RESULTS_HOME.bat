@echo off
title TTDC load tests - results home page
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js was not found. Install it from https://nodejs.org and run this again. & pause & exit /b 1)
echo Builds index.html in this folder and keeps it up to date.
echo Paste a new results folder here and the home page updates within about 15 seconds.
echo Keep this window open (you can minimise it). Close it to stop.
echo.
node "_home_builder\build_home.js" --watch --open
pause
