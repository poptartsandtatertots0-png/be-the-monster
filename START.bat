@echo off
chcp 65001 >nul
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b)
if not exist node_modules call npm install
echo.
echo Game starting at http://localhost:3000
node server.js
pause
