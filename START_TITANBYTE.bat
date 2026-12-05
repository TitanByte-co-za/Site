@echo off
setlocal
cd /d "%~dp0invoice-studio"
if errorlevel 1 (echo Could not open the Invoice Studio folder. & pause & exit /b 1)
where node >nul 2>nul
if errorlevel 1 (echo Install Node.js 24 or newer to run TitanByte. & pause & exit /b 1)
set "NODE_MAJOR="
for /f "delims=" %%v in ('node -p "Number(process.versions.node.split('.')[0])" 2^>nul') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR (echo Could not read the installed Node.js version. & pause & exit /b 1)
if %NODE_MAJOR% LSS 24 (echo Node.js 24 or newer is required. Detected major version %NODE_MAJOR%. & pause & exit /b 1)
if not exist node_modules\esbuild\package.json call npm ci --ignore-scripts
if errorlevel 1 (pause & exit /b 1)
call npm run build:meet
if errorlevel 1 (pause & exit /b 1)
powershell -NoProfile -Command "$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 8080); try { $listener.Start(); $listener.Stop(); exit 0 } catch { exit 1 }"
if errorlevel 1 (echo Port 8080 is already in use. Close the other server before starting TitanByte. & pause & exit /b 1)
start "TitanByte Server" cmd /k "npm start"
powershell -NoProfile -Command "$deadline = [DateTime]::UtcNow.AddSeconds(60); do { try { $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/healthz' -TimeoutSec 2; if ($health.status -eq 'ok') { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 } while ([DateTime]::UtcNow -lt $deadline); exit 1"
if errorlevel 1 (echo TitanByte did not become ready within 60 seconds. Check the TitanByte Server window. & pause & exit /b 1)
start "" "http://127.0.0.1:8080/?preview=tools-preview-6"
echo TitanByte is ready. Keep the TitanByte Server window open; close it to stop the server.
pause
