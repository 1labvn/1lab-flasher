#!/bin/bash
# Build 1LAB Flasher cho macOS: kiem thu -> file .app -> file .dmg (chay tren may Mac)
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$PWD"

if [ -n "${CI:-}" ]; then
  PY=python
else
  [ -x .venv/bin/python ] || { python3 -m venv .venv; .venv/bin/python -m pip install -r requirements.txt; }
  PY="$ROOT/.venv/bin/python"
fi

VERSION=$("$PY" -c "import sys; sys.path.insert(0, 'app'); from version import VERSION; print(VERSION)")
ARCH=$(uname -m)
APP="dist/1LAB Flasher.app"

"$PY" -m unittest discover -s tests
"$PY" -m PyInstaller --noconfirm --clean --windowed --log-level WARN \
  --name "1LAB Flasher" --icon "$ROOT/app/ui/assets/icon.icns" \
  --osx-bundle-identifier vn.1lab.flasher \
  --paths app --specpath build \
  --add-data "$ROOT/app/ui:ui" \
  --add-data "$ROOT/LICENSE:." \
  --add-data "$ROOT/THIRD_PARTY_NOTICES.md:." \
  --add-data "$ROOT/PRIVACY.md:." \
  --collect-all esptool --collect-all esp_pylib --collect-data certifi \
  app/main.py

PLIST="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleVersion string $VERSION" "$PLIST" 2>/dev/null ||
  /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $VERSION" "$PLIST"
# Sua Info.plist lam hong chu ky, ky lai kieu ad-hoc (chua phai chu ky cua Apple)
codesign --force --deep --sign - "$APP"

# Kiem tra ban dong goi tu chay duoc esptool
"$APP/Contents/MacOS/1LAB Flasher" --esptool version

STAGE=$(mktemp -d)
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
mkdir -p release
DMG="release/1LAB-Flasher-$VERSION-mac-$ARCH.dmg"
hdiutil create -volname "1LAB Flasher" -srcfolder "$STAGE" -ov -format UDZO "$DMG"
rm -rf "$STAGE"

"$PY" tools/make_release.py --mac "$ARCH"
echo "Xong: $DMG"
