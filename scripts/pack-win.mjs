/**
 * 手工组装 Windows 便携版（不依赖 electron-builder 的在线下载）
 *
 * 用法：npm run build && node scripts/pack-win.mjs
 * 产物：release/ZhiJian-win32-x64/ZhiJian.exe（绿色版，数据存在程序目录 data/）
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const staging = path.join(root, '.build', `app-${Date.now()}`)
const outDir = path.join(root, 'release', 'ZhiJian-win32-x64')
const exePath = path.join(outDir, 'ZhiJian.exe')
const electronDist = path.join(root, 'node_modules', 'electron', 'dist')
const iconPath = path.join(root, 'build', 'icon.ico')

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name)
    const d = path.join(dest, entry.name)
    if (entry.isDirectory()) copyDir(s, d)
    else if (entry.isFile()) fs.copyFileSync(s, d)
  }
}

if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('缺少 dist/index.html，请先执行 npm run build')
  process.exit(1)
}

// 1. 准备 asar 内容
fs.mkdirSync(staging, { recursive: true })
copyDir(path.join(root, 'dist'), path.join(staging, 'dist'))
copyDir(path.join(root, 'electron'), path.join(staging, 'electron'))

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
fs.writeFileSync(
  path.join(staging, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      description: pkg.description,
      main: 'electron/main.cjs',
      author: 'ZhiJian',
      dependencies: pkg.dependencies,
    },
    null,
    2,
  ),
)

// 2. 打包 asar
const asarCli = path.join(root, 'node_modules', '@electron', 'asar', 'bin', 'asar.js')
const asarOut = path.join(root, 'release', 'app.asar')
execFileSync(process.execPath, [asarCli, 'pack', staging, asarOut], { stdio: 'inherit' })

// 3. 组装 Electron 运行时（仅首次）
fs.mkdirSync(outDir, { recursive: true })
if (!fs.existsSync(exePath)) {
  if (!fs.existsSync(electronDist)) {
    console.error('缺少 node_modules/electron/dist，请先 npm install')
    process.exit(1)
  }
  copyDir(electronDist, outDir)
  fs.renameSync(path.join(outDir, 'electron.exe'), exePath)
}
fs.copyFileSync(asarOut, path.join(outDir, 'resources', 'app.asar'))
// 便携版标记：主进程据此把用户数据写到同级 data/ 目录
fs.writeFileSync(
  path.join(outDir, 'portable.txt'),
  '便携版标记：删除此文件后，应用会把数据存到 %APPDATA%\\ZhiJian\n',
)

// 4. 写入图标与版本信息
if (fs.existsSync(iconPath)) {
  const ResEdit = await import('resedit')
  const data = fs.readFileSync(exePath)
  const exe = ResEdit.NtExecutable.from(data, { ignoreCert: true })
  const res = ResEdit.NtExecutableResource.from(exe)

  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(iconPath))
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)
  for (const g of groups.length ? groups : [{ id: 1 }]) {
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      g.id,
      1033,
      iconFile.icons.map((i) => i.data),
    )
  }

  const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries)
  if (vis.length) {
    const vi = vis[0]
    vi.setFileVersion(1, 0, 0, 0)
    vi.setProductVersion(1, 0, 0, 0)
    for (const lang of vi.getAllLanguagesForStringValues()) {
      vi.setStringValues(lang, {
        ProductName: '纸间',
        FileDescription: '纸间 · 本地优先的阅读器',
        CompanyName: 'ZhiJian',
        LegalCopyright: 'Copyright © 2026 ZhiJian',
        OriginalFilename: 'ZhiJian.exe',
        InternalName: 'ZhiJian',
      })
    }
    vi.outputToResourceEntries(res.entries)
  }

  res.outputResource(exe)
  const branded = Buffer.from(exe.generate())
  fs.writeFileSync(exePath, branded)
  console.log('图标与版本信息已写入，大小', (branded.length / 1024 / 1024).toFixed(1), 'MB')
}

console.log('已生成：', outDir)
