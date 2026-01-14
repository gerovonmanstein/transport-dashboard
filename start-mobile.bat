@echo off
echo ========================================
echo   Transport Tracker - Mobile App
echo ========================================
echo.

cd /d "%~dp0"

echo [1/2] Checking backend...
docker compose ps 2>nul | findstr "server-1" >nul
if errorlevel 1 (
    echo Backend not running. Starting Docker containers...
    docker compose up -d
    timeout /t 5 /nobreak >nul
) else (
    echo Backend is running!
)

echo.
echo [2/2] Starting mobile app...
echo.
echo Scan the QR code with:
echo   - iOS: Camera app
echo   - Android: Expo Go app
echo.
echo Press Ctrl+C to stop
echo.

cd mobile
cmd /c npm start
