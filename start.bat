@echo off
setlocal
cd /d "%~dp0"
set "TEMP=%CD%\.tmp"
set "TMP=%TEMP%"
if not exist ".tmp" mkdir ".tmp"
if not exist ".venv\Scripts\python.exe" python -m venv .venv
set "PY=.venv\Scripts\python.exe"
"%PY%" -c "import aiohttp,win32job,pytest,importlib.util; assert importlib.util.find_spec('faster_whisper')" 2>nul|| "%PY%" -m pip install --no-cache-dir -r requirements.txt
if errorlevel 1 goto failed
("%PY%" server.py --open
if not errorlevel 1 exit /b 0
echo Andrew's Chat for Codex wurde mit einem Fehler beendet. Siehe Meldung oben.
exit /b 1
)
:failed
echo Start fehlgeschlagen. Python 3.11+ und codex.exe im PATH pruefen.
pause
exit /b 1
