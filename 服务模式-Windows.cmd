@echo off
setlocal
cd /d "%~dp0"
set PYTHONDONTWRITEBYTECODE=1
where py >nul 2>nul
if errorlevel 1 (
  python -m backend.app --open
) else (
  py -3 -m backend.app --open
)
if errorlevel 1 pause
endlocal
