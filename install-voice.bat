@echo off
setlocal
cd /d "%~dp0"
python install_voice.py
if errorlevel 1 (
  echo Installation fehlgeschlagen. Internetverbindung und Python pruefen.
  pause
  exit /b 1
)
echo Sprachmodell installiert. Andrew's Chat for Codex ist bereit.
pause
