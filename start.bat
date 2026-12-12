@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Can cai Node.js tai https://nodejs.org & pause & exit /b 1)
echo Dang khoi dong... Trinh duyet se tu mo sau 2 giay.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3070"
node server.js
pause
