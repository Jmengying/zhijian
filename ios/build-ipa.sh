#!/usr/bin/env bash
# 在 macOS 上构建 iOS 产物
#
# 用法：
#   bash ios/build-ipa.sh              # 生成未签名 IPA（仅越狱设备 / 用于重签）
#   TEAM_ID=XXXXXXXXXX bash ios/build-ipa.sh   # 用你的开发者团队签名并导出 IPA
#
# 前置：安装 Xcode（含命令行工具）、CocoaPods（sudo gem install cocoapods 或 brew install cocoapods）
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"
echo "==> 工作目录：$ROOT"

echo "==> 安装依赖"
npm ci

echo "==> 构建前端"
npm run build

echo "==> 同步 Capacitor iOS 资源"
npx cap sync ios

echo "==> 安装 Pods"
cd ios/App
pod install --repo-update

if [ -n "${TEAM_ID:-}" ]; then
  echo "==> 使用团队 $TEAM_ID 签名归档"
  xcodebuild \
    -workspace App.xcworkspace \
    -scheme App \
    -configuration Release \
    -sdk iphoneos \
    -archivePath build/App.xcarchive \
    DEVELOPMENT_TEAM="$TEAM_ID" \
    CODE_SIGN_STYLE=Automatic \
    archive

  echo "==> 导出 IPA（需要已配置的导出描述文件）"
  cat > build/ExportOptions.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>ad-hoc</string>
  <key>teamID</key>
  <string>${TEAM_ID}</string>
  <key>compileBitcode</key>
  <false/>
  <key>stripSwiftSymbols</key>
  <true/>
</dict>
</plist>
PLIST

  xcodebuild -exportArchive \
    -archivePath build/App.xcarchive \
    -exportPath "$ROOT/release" \
    -exportOptionsPlist build/ExportOptions.plist

  echo "==> 完成：$ROOT/release/App.ipa"
else
  echo "==> 未提供 TEAM_ID，生成未签名 IPA（无法直接安装到普通设备）"
  xcodebuild \
    -workspace App.xcworkspace \
    -scheme App \
    -configuration Release \
    -sdk iphoneos \
    -archivePath build/App.xcarchive \
    CODE_SIGNING_ALLOWED=NO \
    CODE_SIGNING_REQUIRED=NO \
    archive

  rm -rf build/Payload
  mkdir -p build/Payload
  cp -R build/App.xcarchive/Products/Applications/App.app build/Payload/
  cd build
  zip -qry "$ROOT/release/ZhiJian-1.0.0-unsigned.ipa" Payload
  echo "==> 完成：$ROOT/release/ZhiJian-1.0.0-unsigned.ipa"
  echo "    未签名 IPA 只能装到越狱设备，或使用爱思助手 / Sideloadly 等工具重签后再安装。"
fi
