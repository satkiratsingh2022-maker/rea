@echo off
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Error: Node.js is not installed. Please install Node.js 20 or 22 from https://nodejs.org/
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do echo Node.js version: %%v

if not exist "node_modules" (
  echo Installing dependencies ^(first run^)...
  call npm install
  if %errorlevel% neq 0 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

if not exist ".next" (
  echo Building ICT Chart Trainer ^(first run^)...
  call npm run build
  if %errorlevel% neq 0 (
    echo npm run build failed.
    pause
    exit /b 1
  )
)

echo.
echo Starting ICT Chart Trainer at http://localhost:3000
echo Keep this window open while practicing. Press Ctrl+C to stop.
echo.

start "" "http://localhost:3000"
call npm run start
