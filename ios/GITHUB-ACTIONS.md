# 用 GitHub Actions 构建 IPA

Windows 上无法编译 iOS，但 GitHub 提供免费的 macOS 运行器（`macos-15`，自带 Xcode 16 与 CocoaPods），可以直接在云端产出 IPA。

工作流文件：`.github/workflows/ios.yml`

---

## 一、推到 GitHub

项目已初始化好 git 仓库并完成首次提交（`.gitignore` 已排除 `node_modules`、`release`、构建缓存、签名文件与社区书源包）。

在 GitHub 新建一个**空仓库**（不要勾选自动生成 README），然后：

```bash
cd D:\readApp
git remote add origin https://github.com/你的用户名/你的仓库.git
git branch -M main
git push -u origin main
```

> 仓库建议设为 Private。首次 push 需要 GitHub 的个人访问令牌（PAT）或已配置的 Git 凭据。

---

## 二、跑构建

有两条触发路径：

1. **手动触发**：仓库页面 → `Actions` → 左侧 `Build iOS IPA` → `Run workflow`，可选择导出方式（`ad-hoc` / `development` / `app-store`，不配置证书时该选项无效）。
2. **打 tag 自动触发**：`git tag v1.0.0 && git push origin v1.0.0`。

构建大约 5–8 分钟，依次执行：

```
npm ci → npm run build → cap sync ios → pod install
→ xcodebuild archive → 打包 Payload → 上传 artifact
```

完成后在运行记录的 **Artifacts** 里下载 `ZhiJian-iOS`，里面是：

| 场景 | 文件名 | 说明 |
| --- | --- | --- |
| 未配置证书 | `ZhiJian-YYYYMMDD-unsigned.ipa` | 未签名，需重签后才能装到普通设备 |
| 配置了证书 | `ZhiJian-YYYYMMDD-signed.ipa` | 已用你的证书签名，可直接安装 |

---

## 三、未签名 IPA 怎么用

未签名包不能直接双击安装（iOS 会校验签名）。常见做法：

- **Windows 上**：爱思助手 / Sideloadly / AltStore，用你的 Apple ID 重签后安装（免费账号签名有效期 7 天，需定期续签）。
- **越狱设备**：可直接安装。
- **上架 App Store**：必须配置开发者证书（见下一节）。

---

## 四、配置签名证书（可选，产出可直接安装的 IPA）

准备三样东西：

1. `证书.p12`（Apple Developer 后台导出的 iOS Distribution 或 Development 证书，含私钥）
2. `.mobileprovision` 描述文件（包含要安装设备的 UDID，若用 ad-hoc）
3. Team ID（Apple Developer 账号的 10 位团队标识）

转成 base64：

```bash
# macOS / Linux
base64 -i cert.p12 | pbcopy          # macOS
base64 -w0 cert.p12 > cert.txt        # Linux

# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("cert.p12")) | Set-Clipboard
[Convert]::ToBase64String([IO.File]::ReadAllBytes("profile.mobileprovision")) | Set-Clipboard
```

在仓库 `Settings → Secrets and variables → Actions` 添加：

| Secret 名称 | 内容 |
| --- | --- |
| `BUILD_CERTIFICATE_BASE64` | 证书 p12 的 base64 |
| `P12_PASSWORD` | 导出 p12 时设置的密码 |
| `PROVISIONING_PROFILE_BASE64` | 描述文件的 base64 |
| `PROVISIONING_PROFILE_SPECIFIER` | 描述文件的 Name（如 `ZhiJian AdHoc`），可在描述文件详情里看到 |
| `APPLE_TEAM_ID` | 10 位 Team ID |

配置后再次运行工作流，会走签名分支：导入临时钥匙串 → 手动签名归档 → `xcodebuild -exportArchive` 导出 IPA。

> `ad-hoc` 导出的 IPA 只能装到描述文件里登记过 UDID 的设备；`app-store` 用于上架；`development` 用于开发调试。

---

## 五、常见问题

| 现象 | 原因与处理 |
| --- | --- |
| `xcodebuild: error: The project does not contain a scheme named "App"` | 仓库里缺少共享 scheme。本项目已包含 `ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme`，请确认它被提交 |
| `pod install` 失败 | 检查 `ios/App/Podfile` 是否被提交，`node_modules/@capacitor/ios` 是否安装成功 |
| 归档报 `requires a provisioning profile` | 未签名分支应带 `CODE_SIGNING_ALLOWED=NO`；确认没有手动改过 project.pbxproj 的签名设置 |
| 签名分支报 `No signing certificate "iOS Distribution" found` | p12 导入失败或密码错误，检查 `P12_PASSWORD` |
| 构建很慢 | 首次运行需下载 CocoaPods 与 npm 依赖；之后有缓存会快一些 |

免费额度：公开仓库不限时长，私有仓库每月 2000 分钟（macOS 按 10 倍计费，约 200 分钟额度）。单次 iOS 构建消耗约 60–80 分钟额度。
