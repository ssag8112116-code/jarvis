@echo off
chcp 65001 >nul
title JARVIS build
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js is not installed. Install the LTS version from https://nodejs.org and run build.bat again.
  start "" https://nodejs.org
  pause
  exit /b 1
)

echo === 1/3  Installing components ===
call npm install --no-audit --no-fund || goto :err

echo === 2/3  Running tests (security, privacy, functions) ===
call npm test || goto :err

echo === 3/3  Building the installer ===
call npm run dist || goto :err

echo.
echo ===========================================================
echo  DONE.  The files are in the "dist" folder:
echo    JARVIS-Setup-1.0.0.exe     - regular installer
echo    JARVIS-Portable-1.0.0.exe  - single file, no install
echo    JARVIS-1.0.0-win-x64.zip   - for the isolated modes
echo ===========================================================
explorer dist
pause
exit /b 0

:err
echo.
echo [!] The build stopped because of an error (see above).
pause
exit /b 1
