/**
 * 生成 Windows 安装程序（NSIS）
 *
 * 前置：npm run build && node scripts/pack-win.mjs
 * 用法：node scripts/make-installer.mjs
 *
 * 会自动查找 .build/nsis（便携版 NSIS 编译器）；没有时打印获取方式。
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const nsisDir = path.join(root, '.build', 'nsis')
const makensis = path.join(nsisDir, 'Bin', 'makensis.exe')
const srcDir = path.join(root, 'release', 'ZhiJian-win32-x64')
const sevenZip = path.join(root, 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe')

if (!fs.existsSync(makensis)) {
  const archive = path.join(root, '.build', 'nsis.7z')
  if (fs.existsSync(archive) && fs.existsSync(sevenZip)) {
    console.log('解压 NSIS …')
    execFileSync(sevenZip, ['x', archive, `-o${nsisDir}`, '-y'], { stdio: 'inherit' })
  } else {
    console.error(
      [
        '未找到 NSIS 编译器。先执行：',
        '  curl -L -o .build/nsis.7z https://npmmirror.com/mirrors/electron-builder-binaries/nsis-3.0.4.1/nsis-3.0.4.1.7z',
        '  node_modules/7zip-bin/win/x64/7za.exe x .build/nsis.7z -o.build/nsis -y',
        '（或者直接安装 NSIS 并把它加入 PATH）',
      ].join('\n'),
    )
    process.exit(1)
  }
}

if (!fs.existsSync(path.join(srcDir, 'ZhiJian.exe'))) {
  console.error('缺少 release/ZhiJian-win32-x64/ZhiJian.exe，请先执行 node scripts/pack-win.mjs')
  process.exit(1)
}

console.log('编译安装程序 …')
execFileSync(makensis, ['/V2', '/INPUTCHARSET', 'UTF8', 'installer.nsi'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, NSISDIR: nsisDir },
})

const out = fs
  .readdirSync(path.join(root, 'release'))
  .filter((f) => f.endsWith('-setup.exe'))
  .map((f) => ({ f, size: fs.statSync(path.join(root, 'release', f)).size }))
  .sort((a, b) => b.size - a.size)[0]

if (out) console.log(`已生成：release/${out.f} （${(out.size / 1024 / 1024).toFixed(1)} MB）`)
