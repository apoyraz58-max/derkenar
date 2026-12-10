@echo off
rem Kunye gercek Word olcum araci: cift tiklayin.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kunye-olcum.ps1" %*
echo.
pause
