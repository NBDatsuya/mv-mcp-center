@echo off
cd /d "%~dp0"
if not exist node_modules\.modules.yaml goto install
if exist frontend\node_modules\.bin\vite.cmd goto ready
:install
call pnpm.cmd install --frozen-lockfile --ignore-scripts
if errorlevel 1 goto failed
:ready
if not exist frontend\dist\index.html (
 call pnpm.cmd run build
 if errorlevel 1 goto failed
)
node src/main.js
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
