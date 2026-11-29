Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
Var UpdateMode
Var WaitPid
Name "Roda"
OutFile "../../dist/Roda-0.3.8-Windows-Instalador.exe"
InstallDir "$LOCALAPPDATA\Programs\Roda"
InstallDirRegKey HKCU "Software\Roda" "InstallDir"
RequestExecutionLevel user
SetCompressor zlib
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "Instala o Roda para conversar na rede privada do grupo.$\r$\n$\r$\nO componente Tailscale oficial é baixado pela internet. A instalação dele pede autorização de administrador. No primeiro uso, cada amigo entra com sua própria conta na rede do grupo."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "NOTICE.txt"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Roda.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
Function .onInit
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/UPDATE" $R1
  IfErrors normal_install
  StrCpy $UpdateMode "1"
  ${GetOptions} $R0 "/WAITPID=" $WaitPid
  StrCmp $WaitPid "" update_abort
  System::Call 'kernel32::OpenProcess(i 0x00100000, i 0, i $WaitPid) p.r2'
  StrCmp $2 0 process_gone
  System::Call 'kernel32::WaitForSingleObject(p r2, i 30000) i.r3'
  System::Call 'kernel32::CloseHandle(p r2)'
  IntCmp $3 0 process_gone update_abort update_abort
  process_gone:
  Sleep 1500
  Goto normal_install
  update_abort:
  SetErrorLevel 2
  Quit
  normal_install:
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Esta versão do Roda precisa de Windows 64 bits."
    Abort
  ${EndIf}
FunctionEnd
Section "Roda" SecRoda
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "../../dist/Roda-win32-x64/*"
  File "install-network.ps1"
  File "NOTICE.txt"
  WriteRegStr HKCU "Software\Roda" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$DESKTOP\Roda.lnk" "$INSTDIR\Roda.exe"
  CreateDirectory "$SMPROGRAMS\Roda"
  CreateShortcut "$SMPROGRAMS\Roda\Roda.lnk" "$INSTDIR\Roda.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Roda" "DisplayName" "Roda"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Roda" "DisplayVersion" "0.3.8"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Roda" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
SectionEnd
Section "Conexão privada (Tailscale oficial)" SecNetwork
  StrCmp $UpdateMode "1" network_done
  DetailPrint "Preparando a rede privada. Autorize o instalador oficial quando o Windows pedir."
  ExecWait '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\install-network.ps1"' $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION "O Roda foi instalado, mas o Tailscale não foi preparado. Confira a internet e execute novamente este instalador, ou instale pelo site oficial: https://tailscale.com/download/windows"
  ${EndIf}
  network_done:
SectionEnd
Section "Uninstall"
  Delete "$DESKTOP\Roda.lnk"
  Delete "$SMPROGRAMS\Roda\Roda.lnk"
  RMDir "$SMPROGRAMS\Roda"
  !include "uninstall-files.nsh"
  Delete "$INSTDIR\install-network.ps1"
  Delete "$INSTDIR\NOTICE.txt"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Roda"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Roda"
  # Preserve the shared Tailscale installation and personal account settings.
SectionEnd
