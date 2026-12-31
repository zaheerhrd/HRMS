@echo off
title ZKTeco Site Attendance Connector Agent
echo ==============================================================
echo Enterprise HRMS - ZKTeco Site Attendance Connector
echo Supporting Models: CL2010A, CL4000A, MB460/ID, and V2011
echo ==============================================================

if not exist config.json (
    echo [NOTICE] config.json not found! Copying config.json.example to config.json...
    copy config.json.example config.json
    echo Please edit config.json to insert your Server URL and API Key before proceeding.
    pause
    notepad config.json
)

echo Starting agent daemon...
node agent.js
pause
