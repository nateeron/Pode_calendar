@echo off
setlocal
cd /d "%~dp0"

echo Preparing local run (build + serve)...
call build.bat
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)

cd build

where py >nul 2>&1
if %errorlevel% equ 0 (
  echo Open http://localhost:8080
  py -3 serve.py
  goto :done
)

where python >nul 2>&1
if %errorlevel% equ 0 (
  echo Open http://localhost:8080
  python serve.py
  goto :done
)

echo ไม่พบ Python 3 — ติดตั้งจาก https://www.python.org/downloads/
pause
exit /b 1

:done
if errorlevel 1 pause
endlocal