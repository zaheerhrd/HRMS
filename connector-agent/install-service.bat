@echo off
:: Windows Service / Task Scheduler automated installer for Site Connector
echo ==============================================================
echo Enterprise HRMS - ZKTeco Connector Windows Task Installer
echo ==============================================================

set AGENT_DIR=%~dp0
set AGENT_CMD=node "%AGENT_DIR%agent.js"

echo Creating Windows Scheduled Task 'ZKTecoSiteConnector' to run automatically on system startup...
schtasks /create /tn "ZKTecoSiteConnector" /tr "%AGENT_DIR%run-agent.bat" /sc onstart /ru SYSTEM /f

if %ERRORLEVEL% EQU 0 (
    echo [SUCCESS] Windows startup task created successfully!
    echo The connector will now automatically run in the background on system boot.
) else (
    echo [WARNING] Elevated administrator rights required to create system task.
    echo Please right-click this script and select 'Run as Administrator'.
)
pause
