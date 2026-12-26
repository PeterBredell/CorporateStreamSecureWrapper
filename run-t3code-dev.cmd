@echo off
rem Starts the desktop app in dev mode with the portable Node 26.13.1, if it is there.
set "PATH=%USERPROFILE%\tools\node-v26.13.1-win-x64;%PATH%"
cd /d "%~dp0"
pnpm dev:desktop
pause
