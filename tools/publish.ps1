# Dang ban moi len https://1lab.vn/flasher/  (chay sau build.ps1)
param([string]$Key = "$env:USERPROFILE\.ssh\1lab_vps", [string]$Server = "")
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot)
if (-not $Server -and (Test-Path tools\publish.local)) { $Server = (Get-Content tools\publish.local -TotalCount 1).Trim() }
if (-not $Server) { throw "Ghi user@may-chu vao tools\publish.local" }
$manifest = Get-Content release\latest.json -Raw -Encoding UTF8 | ConvertFrom-Json
$setup = "release\$($manifest.url)"
$hash = (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
if ($hash -ne $manifest.sha256) { throw "latest.json khong khop voi bo cai, hay build lai" }
$remote = "/var/www/1lab-flasher"
function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "$step that bai" } }
scp -i $Key -o IdentitiesOnly=yes $setup "${Server}:$remote/$($manifest.url)"; Assert-Ok "Tai bo cai"
scp -i $Key -o IdentitiesOnly=yes release\latest.json "${Server}:$remote/latest.json.new"; Assert-Ok "Tai latest.json"
# Doi latest.json sau cung de nguoi dung khong thay ban moi khi bo cai chua len du
ssh -i $Key -o IdentitiesOnly=yes $Server "cd $remote && echo '$hash  $($manifest.url)' | sha256sum -c - && cp $($manifest.url) 1LAB-Flasher-Setup.exe && chmod 644 *.exe latest.json.new && mv latest.json.new latest.json"; Assert-Ok "Kich hoat ban moi"
Write-Host "Da phat hanh v$($manifest.version): https://1lab.vn/flasher/1LAB-Flasher-Setup.exe"
