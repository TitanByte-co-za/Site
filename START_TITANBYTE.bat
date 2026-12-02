@echo off
cd /d "%~dp0invoice-studio"
where node >nul 2>nul
if errorlevel 1 (echo Install Node.js 24 or newer to run TitanByte. & pause & exit /b 1)
if not exist node_modules\esbuild\package.json call npm ci --ignore-scripts
if errorlevel 1 (pause & exit /b 1)
if not exist meet\public\room.bundle.mjs call npm run build:meet
if errorlevel 1 (pause & exit /b 1)
start "" "http://127.0.0.1:8080/?preview=tools-preview-6"
call npm start
pause
