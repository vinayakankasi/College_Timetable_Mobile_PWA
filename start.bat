@echo off
cd /d "%~dp0"
set /p DB_PASS=Enter your MySQL root password (blank if none): 
call npm install
node seed.js
if errorlevel 1 (echo Seed failed & pause & exit /b 1)
echo.
echo Open http://localhost:3000 in your browser. Press Ctrl+C to stop.
node server.js
