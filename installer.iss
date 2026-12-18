; Bộ cài 1LAB Flasher - biên dịch bằng Inno Setup 6
#ifndef AppVersion
  #define AppVersion "1.5.0"
#endif

[Setup]
AppId={{7E0B5C2A-4B7D-4E0F-9A51-1AB0F1A50001}
AppName=1LAB Flasher
AppVersion={#AppVersion}
AppPublisher=1LAB
DefaultDirName={autopf}\1LAB Flasher
DefaultGroupName=1LAB Flasher
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
VersionInfoVersion={#AppVersion}
VersionInfoCompany=1LAB
VersionInfoProductName=1LAB Flasher
VersionInfoProductVersion={#AppVersion}
VersionInfoProductTextVersion={#AppVersion}
InfoBeforeFile=installer-privacy.txt
OutputDir=release
OutputBaseFilename=1LAB-Flasher-Setup-{#AppVersion}
SetupIconFile=app\ui\assets\icon.ico
UninstallDisplayIcon={app}\1LAB Flasher.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Tasks]
Name: "autoupdate"; Description: "Tự kiểm tra bản cập nhật khi mở phần mềm (kết nối 1lab.vn)"
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "dist\1LAB Flasher\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[UninstallDelete]
Type: files; Name: "{app}\no-auto-update"

[Icons]
Name: "{group}\1LAB Flasher"; Filename: "{app}\1LAB Flasher.exe"
Name: "{autodesktop}\1LAB Flasher"; Filename: "{app}\1LAB Flasher.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\1LAB Flasher.exe"; Description: "{cm:LaunchProgram,1LAB Flasher}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\1LAB Flasher.exe"; Flags: nowait; Check: IsAutoUpdate

[Code]
procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
  begin
    if WizardIsTaskSelected('autoupdate') then
      DeleteFile(ExpandConstant('{app}\no-auto-update'))
    else
      SaveStringToFile(ExpandConstant('{app}\no-auto-update'), '', False);
  end;
end;

function IsAutoUpdate: Boolean;
begin
  Result := ExpandConstant('{param:UPDATE|0}') = '1';
end;

function HasWebView2: Boolean;
var
  Version, Key: String;
begin
  Key := 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  Result := RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\' + Key, 'pv', Version)
    or RegQueryStringValue(HKLM, 'SOFTWARE\' + Key, 'pv', Version)
    or RegQueryStringValue(HKCU, 'SOFTWARE\' + Key, 'pv', Version);
end;

function InitializeSetup: Boolean;
begin
  if not HasWebView2 then
    SuppressibleMsgBox('Máy chưa có Microsoft Edge WebView2 Runtime. Hãy cài WebView2 từ trang của Microsoft để 1LAB Flasher hiển thị đúng.', mbInformation, MB_OK, IDOK);
  Result := True;
end;
