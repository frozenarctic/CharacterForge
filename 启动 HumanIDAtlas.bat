@echo off
setlocal
title HumanIDAtlas Local Server
cd /d "%~dp0"

set "PYTHON=py"
where py >nul 2>nul
if errorlevel 1 (
    set "PYTHON=python"
    where python >nul 2>nul
    if errorlevel 1 (
        echo Python 3 was not found. Install it and enable Add Python to PATH.
        pause
        exit /b 1
    )
)

echo Starting HumanIDAtlas...
echo URL: http://localhost:8899/web/index.html
echo Close this window to stop the local server.
echo.

start "" "http://localhost:8899/web/index.html"
%PYTHON% tools\hair_studio_server.py --host 127.0.0.1 --port 8899

if errorlevel 1 (
    echo.
    echo Startup failed. Make sure port 8899 is available.
    pause
)
