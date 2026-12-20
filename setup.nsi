Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "LogicLib.nsh"
!define VERSION "1.6.1"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Andrew's Chat for Codex"
VIAddVersionKey "FileDescription" "Andrew's Chat for Codex Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Andrew's Chat for Codex Contributors"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\AndrewsChatForCodex"
Name "Andrew's Chat for Codex"
BrandingText "Andrew's Chat for Codex ${VERSION}"
InstallDir "$LOCALAPPDATA\Programs\Andrew's Chat for Codex"
Var desktopLink
Var menuDir

!ifdef TEST
OutFile ".tmp\Setup-Test.exe"
!else
OutFile ".tmp\andrews-chat-for-codex-setup.exe"
!endif

!define MUI_WELCOMEPAGE_TITLE "Andrew's Chat for Codex für Windows"
!define MUI_WELCOMEPAGE_TEXT "Dieses Setup installiert Andrew's Chat for Codex für dein Windows-Konto und erstellt Verknüpfungen auf dem Desktop und im Startmenü.$\r$\n$\r$\nDu benötigst Python 3.13 und die Codex CLI im PATH. Melde dich über die Codex CLI mit deinem ChatGPT-Konto an.$\r$\n$\r$\nSchließe vor einem Update alle Tabs von Andrew's Chat for Codex."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TEXT "Starte Andrew's Chat for Codex über das Desktop-Symbol. Beim ersten Start werden Python-Pakete aus dem Internet installiert.$\r$\n$\r$\nFür das optionale Diktat findest du im Startmenü den Eintrag Spracheingabe installieren."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Function .onInit
  SetShellVarContext current
  !ifdef TEST
    StrCpy $INSTDIR "$EXEDIR\Test Programme\Andrew's Chat for Codex"
    StrCpy $desktopLink "$EXEDIR\Test Desktop\Andrew's Chat for Codex.lnk"
    StrCpy $menuDir "$EXEDIR\Test Menu\Andrew's Chat for Codex"
    CreateDirectory "$EXEDIR\Test Desktop"
  !else
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Andrew's Chat for Codex"
    StrCpy $menuDir "$SMPROGRAMS\Andrew's Chat for Codex"
    ReadRegStr $desktopLink HKCU "${UNKEY}" "DesktopLink"
    StrCmp $desktopLink "" 0 done
    StrCpy $desktopLink "$DESKTOP\Andrew's Chat for Codex.lnk"
    IfFileExists "$desktopLink" 0 done
    StrCpy $desktopLink "$DESKTOP\Andrew's Chat for Codex (installiert).lnk"
    done:
  !endif
FunctionEnd

Section "Andrew's Chat for Codex"
  SetOutPath "$INSTDIR"
  File "server.py" "voice.py" "bridge.py" "workspace.py" "rpc.py" "requirements.txt"
  File "start.bat" "install-voice.bat" "install_voice.py" "README.md"
  File "THIRD_PARTY_NOTICES.md" "markdown-it.LICENSE" "highlight.LICENSE"
  SetOutPath "$INSTDIR\static\i18n"
  File "static\i18n\*.js"
  SetOutPath "$INSTDIR\static"
  File "static\*.js" "static\*.css" "static\index.html" "static\andrewschat.ico"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$menuDir"
  ClearErrors
  CreateShortcut "$desktopLink" "$INSTDIR\start.bat" "" "$INSTDIR\static\andrewschat.ico"
  CreateShortcut "$menuDir\Andrew's Chat for Codex.lnk" "$INSTDIR\start.bat" "" "$INSTDIR\static\andrewschat.ico"
  CreateShortcut "$menuDir\Spracheingabe installieren.lnk" "$INSTDIR\install-voice.bat" "" "$INSTDIR\static\andrewschat.ico"
  CreateShortcut "$menuDir\Deinstallieren.lnk" "$INSTDIR\Uninstall.exe"
  IfErrors 0 linksOK
    MessageBox MB_ICONEXCLAMATION "Eine Verknüpfung konnte nicht erstellt werden. Starte $INSTDIR\start.bat." /SD IDOK
  linksOK:
  !ifndef TEST
    WriteRegStr HKCU "${UNKEY}" "DisplayName" "Andrew's Chat for Codex"
    WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\static\andrewschat.ico"
    WriteRegStr HKCU "${UNKEY}" "DesktopLink" "$desktopLink"
    WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
    WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  !endif
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  !ifndef TEST
    StrCmp $INSTDIR "$LOCALAPPDATA\Programs\Andrew's Chat for Codex" +2
    Abort
    StrCpy $menuDir "$SMPROGRAMS\Andrew's Chat for Codex"
    ReadRegStr $desktopLink HKCU "${UNKEY}" "DesktopLink"
    StrCmp $desktopLink "$DESKTOP\Andrew's Chat for Codex.lnk" removeLink
    StrCmp $desktopLink "$DESKTOP\Andrew's Chat for Codex (installiert).lnk" removeLink skipLink
    removeLink:
      Delete "$desktopLink"
    skipLink:
    DeleteRegKey HKCU "${UNKEY}"
    Delete "$menuDir\Andrew's Chat for Codex.lnk"
    Delete "$menuDir\Spracheingabe installieren.lnk"
    Delete "$menuDir\Deinstallieren.lnk"
    RMDir "$menuDir"
    Delete "$INSTDIR\server.py"
    Delete "$INSTDIR\bridge.py"
    Delete "$INSTDIR\workspace.py"
    Delete "$INSTDIR\rpc.py"
    Delete "$INSTDIR\voice.py"
    Delete "$INSTDIR\install_voice.py"
    Delete "$INSTDIR\start.bat"
    Delete "$INSTDIR\install-voice.bat"
    Delete "$INSTDIR\requirements.txt"
    Delete "$INSTDIR\README.md"
    Delete "$INSTDIR\THIRD_PARTY_NOTICES.md"
    Delete "$INSTDIR\markdown-it.LICENSE"
    Delete "$INSTDIR\highlight.LICENSE"
    Delete "$INSTDIR\Uninstall.exe"
    RMDir /r "$INSTDIR\static"
    RMDir /r "$INSTDIR\.venv"
    RMDir /r "$INSTDIR\.tmp"
    RMDir /r "$INSTDIR\__pycache__"
    RMDir /r "$INSTDIR\speech-model"
    RMDir "$INSTDIR"
  !endif
SectionEnd
