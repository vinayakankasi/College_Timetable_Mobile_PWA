@echo off
cd /d "%~dp0"
set /p DB_PASS=Enter your MySQL root password (blank if none): 
node server.js
