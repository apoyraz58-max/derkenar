@echo off
rem Künye: Windows kurulum ve güncelleme. Çift tıklayın.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm '{{BASE_URL}}kur-windows.txt' | iex"
echo.
pause
