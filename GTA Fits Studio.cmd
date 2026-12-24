@echo off
setlocal
title GTA Fits Studio
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "URL=http://127.0.0.1:18420"

set "PY="
if exist "%LOCALAPPDATA%\Programs\Save Garage\app\python\python.exe" (
    set "PY=%LOCALAPPDATA%\Programs\Save Garage\app\python\python.exe"
) else if exist "%ProgramFiles%\Save Garage\app\python\python.exe" (
    set "PY=%ProgramFiles%\Save Garage\app\python\python.exe"
) else (
    where python >nul 2>&1
    if not errorlevel 1 set "PY=python"
)

if "%PY%"=="" (
    echo [ERROR] Python runtime not found. Please install Save Garage or Python 3.11+.
    pause
    exit /b 1
)

set "EDGE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%URL%/api/status' -TimeoutSec 1; exit 0 } catch { exit 1 }"
if errorlevel 1 (
    start "" /MIN "%PY%" "%APP_DIR%\backend\server.py" --port 18420
    for /L %%i in (1,1,20) do (
        powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%URL%/api/status' -TimeoutSec 1; exit 0 } catch { exit 1 }"
        if not errorlevel 1 goto open_ui
        timeout /t 1 /nobreak >nul
    )
)

:open_ui
if not "%EDGE%"=="" (
    start "" "%EDGE%" --app=%URL% --window-size=1380,880
) else (
    start "" "%URL%"
)
endlocal
