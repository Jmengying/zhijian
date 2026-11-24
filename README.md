# 纸间 · 本地优先的小说与漫画阅读器

一个以本地文件、阅读进度和缓存数据为核心的阅读器。界面采用 iOS 极简风格：侧边栏导航、系统灰背景、零阴影卡片、大封面与统一线性图标。Web / PWA 可直接运行，并预留 Capacitor（Android / iOS）与 Tauri（Windows）打包入口。

## 快速开始

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 产物在 dist/
npm run serve    # 构建后使用：http://localhost:4173（含本地书源代理）
```

首次打开会载入 4 本原创小说 + 2 本原创漫画作为示例；也可以直接导入自己的文件。

## 功能

- **双书架**：小说 / 漫画一键切换，网格 / 列表视图，书箱分组、批量删除、批量移动、本地搜索、排序。
- **阅读器**：翻页与滚动模式，滑动 / 淡入 / 无动画过渡，字号、行高、字体、字重、段间距、首行缩进、字间距、页边距、对齐可调。
- **外观**：纸白 / 护眼 / 夜间 / 纯黑 / 自定义背景色，背景图片、亮度、8 种强调色、亮色 / 暗色 / 跟随系统。
- **交互**：三栏 / 左右 / 仅右侧 / 关闭点击翻页，双击显隐工具栏，自动隐藏，屏幕常亮，页脚进度。
- **朗读**：系统 TTS，语速、音调、中文语音选择，暂停 / 继续 / 停止。
- **标记**：阅读位置书签、选中文字高亮、备注、跳转。
- **在线书源**：兼容 Legado 书源结构，支持 CSS 选择器、XPath、JSONPath、正则与 JavaScript 规则；跨源并行搜索、结果按关键词相关性排序、点击结果先预览书籍详情与目录、再加入书架、JSON API、GBK / GB2312 / GB18030、目录分页、正文多页抓取与本地缓存。
- **统计**：连续阅读天数、总时长、日均时长、7 天柱状图、30 天折线图、每本书时长饼图、每日目标。
- **本地优先**：书籍、封面、章节、进度、书签、统计全部存储在本机 IndexedDB / localStorage，无需登录。

## 本地导入格式

| 类型 | 格式 | 说明 |
| --- | --- | --- |
| 小说 | EPUB、TXT、MOBI、AZW、AZW3、FB2、HTML/HTM/XHTML、MD/Markdown、DOCX | 自动提取封面、目录、章节与 EPUB 内页插画；TXT / 网页自动识别 UTF-8 / GBK / GB18030 |
| 漫画 | PDF、CBZ、CBR、CB7、CBT、ZIP、RAR、7Z | 自动按文件夹分话；CBR / CB7 / CBT / RAR / 7Z 由本地 WASM 解压 |
| 图片 | JPG、PNG、WebP、GIF、BMP、AVIF | 选择多张图片或整个文件夹，自动合成为一本漫画 |
| PDF | 逐页渲染 | 作为图像型漫画阅读，最多导入前 200 页 |

导入时可一次选择多个文件或整个文件夹。压缩包同名书籍会按「书名 + 作者」去重。

> EPUB 内页插画会在导入时提取并跟随正文排版显示；旧版本导入的书籍没有保存图片数据，需要删除后重新导入一次。

> EPUB 内页插画会在导入时提取并跟随正文排版显示；旧版本导入的书籍没有保存图片数据，需要删除后重新导入一次。

## 在线书源与本地代理

书源管理页可导入 Legado 单源或书源包（粘贴 JSON、订阅链接、本地文件、内置示例包）。批量导入超过 30 个源时会**默认停用**，避免一次搜索发起数百个请求；可用源列表的搜索框筛选后「启用筛选」。

浏览器直接请求第三方站点会被 CORS 拦截，因此项目内置了一个本地代理：

- 开发环境：Vite 中间件 `/__fetch?url=…`
- 构建产物：`npm run serve` 启动的 Node 服务同样提供 `/__fetch?url=…`
- 默认代理已写入「我的 → 网络代理」；部署为纯静态站点时需替换成你自己的 CORS 代理。

### 940 个社区书源的实测结论

使用 `8月精选书源940个.json` 验证：

- 940 个源可完整导入（+1 个内置示例源），导入过程无报错；批量源默认停用。
- 规则中包含 `java.*`、`webView` 或大量 `@js` 的源，纯网页环境无法完全兼容（约 489 个含 JS、246 个含 Java、47 个需要 WebView）。
- 站点改版会让旧规则失效，部分源本身标注「搜索失效」。
- 在人工抽样的 15 个普通规则源中：
  - **95590小说**：搜索 → 1214 章目录 → 正文 21,548 字，完整可读；
  - **错层小说**：搜索「剑来」→ 返回 7 条 → 打开目录 → 正文 15,889 字，完整可读；
  - 若初文学：搜索可用，但站点目录改为 AJAX 加载，目录/正文失败；
  - 棉花糖：搜索与 1312 章目录可用，正文规则失效；
  - 其余多数为 404、403、域名失效或规则不匹配。

因此：**导入与搜索引擎可用，但社区书源能否读完取决于源规则是否仍然匹配站点**。建议先用单个源测试，再决定是否批量启用。若要更高覆盖率，需要针对站点更新规则，或在原生壳中补齐 Legado 的 Java / WebView 能力。

### 规则兼容范围

- 选择器链：`class.xxx`、`tag.xxx`、`id.xxx`、`a@href`、`p@text`、`.content@html`、`li!0`、`p.1`、`:eq(n)`、`:contains(...)`。
- JSONPath：`$.data.content`、`$..books[*]`、数组索引。
- XPath：`//div[@class="book"]`、属性节点。
- 正则：`##pattern##replacement`。
- JS：`<js>…</js>`、`@js:`、`result` 变量、常用 `java.encodeURI / base64Encode / getString` 子集。
- 请求：GET / POST、`{{key}}`、`{{page}}`、URL 后附 `{"method":"POST","body":"…","charset":"gbk"}` 选项、来源自定义 Header。
- 暂不支持：完整 Java API、登录 / Cookie 交互、WebView 专用源、Legado 专有变量。

## 跨平台与打包

已构建好的安装包在 **`release/`**（说明见 `release/README.md`）：

| 平台 | 产物 | 构建方式 |
| --- | --- | --- |
| Windows | `release/ZhiJian-win32-x64/ZhiJian.exe` | Electron 便携版，`npm run build && node scripts/pack-win.mjs` |
| Android | `release/ZhiJian-1.0.0.apk` | Capacitor + Gradle，`npm run build && npx cap sync android && cd android && ./gradlew assembleRelease` |
| iOS | `ios/` Xcode 工程 | 需 macOS；或推送后由 GitHub Actions 云端构建（`.github/workflows/ios.yml`） |
| Web / PWA | `dist/` | `npm run build`，可部署为静态站点 |

- 桌面版把 `dist/` 装进 Electron 外壳，主进程在 `127.0.0.1` 启动静态服务，因此在线书源可复用 `/__fetch` 代理，不受跨域限制。
- Android / iOS 通过 `CapacitorHttp` 发原生请求，同样绕过 WebView 的 CORS；`proxyUrl` 在原生环境自动置空。
- 桌面版为绿色版：所有数据存在程序目录的 `data/` 下；移动端存在应用私有目录。
- iOS 应用必须由 macOS 上的 Xcode 编译。Windows 下走 GitHub Actions：推仓库后在 Actions → Build iOS IPA → Run workflow，下载未签名 IPA（`ZhiJian-<版本>-unsigned.ipa`），签名自行处理；本地 Mac 也可执行 `bash ios/build-ipa.sh`。工程里已配置显示名、图标、启动图、共享 scheme、workspace 描述文件、ATS 明文网络与后台音频。

## 数据与隐私

- 书籍文件、漫画页面、封面、章节缓存：IndexedDB（`zhijian-reader`）。
- 阅读进度、书签、统计、书源、偏好：localStorage（`zhijian-store-v1`）。
- 导入的文件只在浏览器 / WebView 内解析，不会上传。
- 首次启动书架为空，不会自动写入任何示例数据；需要体验时可点书架空状态的「载入示例」。
- 「我的」页可导出 / 恢复阅读数据（不含书籍文件），也可一键清空本地数据（书籍、进度、书签、阅读统计）。

## 快捷键

| 按键 | 功能 |
| --- | --- |
| `→` / `Space` | 下一页 / 向下滚动 |
| `←` | 上一页 / 向上滚动 |
| `F` | 显隐工具栏 |
| `Esc` | 关闭面板 / 返回书架 |
| 双击正文 | 显隐工具栏 |

## 项目结构

```
src/
  pages/        书架、书源、统计、我的、阅读器
  components/   书籍详情、导入面板、阅读设置、通用 UI
  lib/          EPUB/TXT/MOBI/FB2/DOCX/漫画导入、书源引擎、统计、主题
  store/        本地状态与持久化
public/
  demo-source/  内置离线书源与示例站点
  libarchive/   CBR/CB7/CBT 解压 wasm
server.mjs      生产静态服务 + 本地书源代理
```
