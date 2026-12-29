@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python -B ops/preflight.py
) else (
  py -3 -B ops/preflight.py
)
set "code=%errorlevel%"
pause
exit /b %code%
