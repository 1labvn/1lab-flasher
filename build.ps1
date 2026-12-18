# Build 1LAB Flasher: kiem thu -> file exe -> bo cai Setup.exe
# -Stage app / installer: dung trong CI de ky file exe truoc khi tao bo cai
param([ValidateSet("all", "app", "installer")][string]$Stage = "all")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if ($env:CI) {
    $py = "python"
} else {
    $py = ".\.venv\Scripts\python.exe"
    if (-not (Test-Path $py)) {
        python -m venv .venv
        & $py -m pip install -r requirements.txt
    }
}
function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "$step that bai" } }

if ($Stage -ne "installer") {
    # Anh trong app\ui\assets da nam trong git; chi tao lai khi co ban thiet ke goc
    if (Test-Path design\mockup.webp) { & $py tools\make_assets.py; Assert-Ok "Tao anh" }
    & $py -m unittest discover -s tests; Assert-Ok "Kiem thu"
    & $py tools\make_version_info.py; Assert-Ok "Thong tin phien ban"
    & $py -m PyInstaller --noconfirm --clean --windowed --log-level WARN `
        --name "1LAB Flasher" --icon "$PSScriptRoot\app\ui\assets\icon.ico" `
        --version-file "$PSScriptRoot\build\version_info.txt" `
        --paths app --specpath build `
        --add-data "$PSScriptRoot\app\ui;ui" `
        --add-data "$PSScriptRoot\LICENSE;." `
        --add-data "$PSScriptRoot\THIRD_PARTY_NOTICES.md;." `
        --add-data "$PSScriptRoot\PRIVACY.md;." `
        --collect-all esptool --collect-all esp_pylib `
        app\main.py
    Assert-Ok "PyInstaller"
}

if ($Stage -ne "app") {
    $iscc = @(
        "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
        "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
        "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $iscc) { throw "Chua cai Inno Setup 6 (winget install JRSoftware.InnoSetup)" }
    $version = & $py -c "import sys; sys.path.insert(0, 'app'); from version import VERSION; print(VERSION)"
    & $iscc "/DAppVersion=$version" /Q installer.iss; Assert-Ok "Inno Setup"
    # Trong CI, latest.json duoc tao sau khi bo cai da ky
    if (-not $env:CI) {
        & $py tools\make_release.py; Assert-Ok "Tao latest.json"
        Write-Host "Xong: release\1LAB-Flasher-Setup-$version.exe va release\latest.json"
    }
}
