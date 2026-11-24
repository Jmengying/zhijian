# 用 GitHub Actions 产出未签名 IPA

Windows 上没有 iOS 工具链，用 GitHub 免费的 macOS 运行器（`macos-15`，自带 Xcode 16 + CocoaPods）编译，**只产出未签名 IPA**，签名由你自己处理。

工作流：`.github/workflows/ios.yml`

---

## 一、推仓库

项目已经是 git 仓库并完成提交。在 GitHub 新建空仓库后：

```bash
cd D:\readApp
git remote add origin https://github.com/你的用户名/你的仓库.git
git branch -M main
git push -u origin main
```

> 建议 Private。keystore、构建产物、社区书源包都已在 `.gitignore` 里，不会推上去。

---

## 二、跑构建

**方式 A：手动**。仓库页 → `Actions` → 左侧 `Build iOS IPA` → `Run workflow`。

**方式 B：打 tag**。会额外自动创建 Release 并附上 IPA，下载更方便：

```bash
git tag v1.0.0
git push origin v1.0.0
```

单次约 5–8 分钟。步骤：`npm ci` → `npm run build` → `cap sync ios` → `pod install` → `xcodebuild archive`（不签名）→ 打包 Payload → 上传。

产出文件名：`ZhiJian-<版本号>-unsigned.ipa`

取包位置：运行记录的 **Artifacts → ZhiJian-iOS-ipa**，或（打 tag 时）仓库 **Releases** 页面。

---

## 三、这个 IPA 长什么样

```
Payload/
└── App.app/
    ├── App                      arm64 可执行文件
    ├── Info.plist               CFBundleIdentifier = com.zhijian.reader
    ├── Assets.car               图标与启动图
    ├── Public/                  前端资源（dist 全量）
    └── (没有 embedded.mobileprovision，也没有 _CodeSignature)
```

- 架构：`arm64`（真机），用 `-sdk iphoneos` 编译，工作流里会打印 `lipo -info` 结果。
- 包名：`com.zhijian.reader`，显示名"纸间"，版本取 `package.json` 的 `version`。
- 未签名，所以直接安装会被 iOS 拒绝。用你自己的方式重签即可：Sideloadly、爱思助手、AltStore、`codesign` + `ldid`、或 Xcode 的 Re-sign 流程都能吃这个包。

重签时注意保持 bundle id 与描述文件一致；若你要换 bundle id，重签工具里改即可，不必回仓库改。

---

## 四、如果要改构建参数

| 需求 | 改哪里 |
| --- | --- |
| 换 macOS / Xcode 版本 | 工作流 `runs-on: macos-15`；需要特定 Xcode 时加一步 `sudo xcode-select -s /Applications/Xcode_16.2.app` |
| 改最低系统版本 | `ios/App/App.xcodeproj/project.pbxproj` 的 `IPHONEOS_DEPLOYMENT_TARGET`（当前 14.0） |
| 改版本号 | 根目录 `package.json` 的 `version`（IPA 文件名与 `CFBundleShortVersionString` 都取它） |
| 改包名 | `capacitor.config.json` 的 `appId`，再执行一次 `npx cap sync ios` |
| 想要签名包 | 本工作流不含签名；你在本地/其他流水线重签即可 |

---

## 五、常见失败

| 报错 | 原因 |
| --- | --- |
| `does not contain a scheme named "App"` | 缺共享 scheme。本项目已包含 `ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme` |
| `App.xcworkspace/contents.xcworkspacedata: no such file` | 缺 workspace 描述文件。本项目已包含，`pod install` 会再改写它 |
| `Sandbox: bash(...) deny file-read-data` | Xcode 15+ 的脚本沙箱。工作流已传 `ENABLE_USER_SCRIPT_SANDBOXING=NO` |
| `pod install` 失败 | 确认 `ios/App/Podfile`、`package-lock.json` 已提交，`npm ci` 成功 |
| `未找到 App.app` | 归档失败，看上一步日志；工作流会列出 xcarchive 目录结构 |
| Actions 不触发 | 默认分支不是 `main`，或仓库 Actions 被禁用（Settings → Actions → Allow all actions） |
