@echo off
cd /d "%~dp0"
set CI=1
if not exist node_modules call npm install
start "" /b cmd /c "ping -n 12 127.0.0.1 >nul & start http://localhost:3000"
call npm start
pause
