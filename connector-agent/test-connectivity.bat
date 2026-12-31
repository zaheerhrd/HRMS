@echo off
title ZKTeco Connectivity Test & Diagnostic Tool
color 0F
cls
echo ==============================================================
echo Enterprise HRMS - ZKTeco Connectivity Verification
echo Step-by-Step Segment Verification
echo ==============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please install Node.js (v18+) from https://nodejs.org
    echo After installing, restart this batch file.
    echo.
    pause
    exit /b 1
)

node diagnostic.js

echo.
echo ==============================================================
echo Test run complete. Press any key to close this window.
echo ==============================================================
pause >nul
