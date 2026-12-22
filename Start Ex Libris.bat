@echo off
title Ex Libris
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
if errorlevel 1 (
  echo.
  echo Something went wrong. Press any key to close this window.
  pause >nul
)
