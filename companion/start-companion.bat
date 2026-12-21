@echo off
title To-do Calendar companion
cd /d "%~dp0"
where python >nul 2>nul && (python server.py %*) || (py -3 server.py %*)
pause
