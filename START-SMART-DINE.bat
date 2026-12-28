@echo off
setlocal
title Smart Dine Cafe Launcher
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0START-SMART-DINE.ps1"
if errorlevel 1 (
  echo.
  echo Smart Dine could not start. Read the error above.
  pause
)
endlocal
