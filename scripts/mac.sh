#!/bin/bash
set -euo pipefail
version=$(node -p 'require("./package.json").version')
arch=$(uname -m)
nodebin=${NODE_BINARY:-$(command -v node)}
nodehome=$(cd "$(dirname "$nodebin")/.." && pwd)
if otool -L "$nodebin" | grep -Eq '/(homebrew|usr/local)/'; then echo 'Use a standalone Node runtime'; exit 1; fi
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
app="$stage/Twinspin.app"
res="$app/Contents/Resources"
mkdir -p "$res" "$app/Contents/MacOS"
swiftc -O mac/Twinspin.swift -o "$app/Contents/MacOS/Twinspin"
cp -L "$nodebin" "$res/node"
if test -f "$nodehome/LICENSE"; then cp "$nodehome/LICENSE" "$res/NODE-LICENSE"; else
 curl -fsSL "https://raw.githubusercontent.com/nodejs/node/$("$nodebin" -v)/LICENSE" -o "$res/NODE-LICENSE"
fi
unzip -q "release/twinspin-local-v$version.zip" -d "$stage"
cp -R "$stage/twinspin-local-v$version/." "$res/"
mkdir "$stage/image"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Twinspin</string>
<key>CFBundleIdentifier</key><string>io.github.raghav2005.twinspin</string>
<key>CFBundleName</key><string>Twinspin</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>CFBundleVersion</key><string>$version</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSAppleEventsUsageDescription</key><string>Request offline listening for the Twinspin playlist in Music.</string>
<key>LSUIElement</key><true/>
<key>CFBundleIconFile</key><string>Twinspin.icns</string>
</dict></plist>
PLIST
icons="$stage/Twinspin.iconset"
mkdir "$icons"
for n in 16 32 128 256 512; do
 sips -z "$n" "$n" public/icon-512.png --out "$icons/icon_${n}x${n}.png" >/dev/null
 sips -z "$((2*n))" "$((2*n))" public/icon-512.png --out "$icons/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$res/Twinspin.icns"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$res/node"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
"$res/node" scripts/smoke.mjs "$res"
"$res/node" scripts/desktop-smoke.mjs "$res"
mv "$app" "$stage/image/"
ln -s /Applications "$stage/image/Applications"
file="release/Twinspin-v$version-$arch.dmg"
hdiutil create -ov -fs HFS+ -volname Twinspin -srcfolder "$stage/image" -format UDZO "$file"
hdiutil verify "$file"
(cd release && shasum -a 256 "$(basename "$file")" > "$(basename "$file").sha256")
