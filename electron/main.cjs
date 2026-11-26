'use strict'

/**
 * 纸间 · 桌面端主进程
 * 在 127.0.0.1 上启动一个只读静态服务器（内含书源 CORS 代理），
 * 这样渲染进程既可以使用同源的 /__fetch 代理，也不受 file:// 的路径限制。
 */

const { app, BrowserWindow, Menu, shell, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')

// 统一应用名，安装版的用户数据落在 %APPDATA%\ZhiJian
app.setName('ZhiJian')

// 便携模式：仅当 exe 同级存在 portable.txt 时，把用户数据放在程序目录，
// 安装版（NSIS）走系统默认的 %APPDATA%\ZhiJian，卸载时可随应用一起清理
const PORTABLE_DATA = (() => {
  try {
    const exeDir = path.dirname(process.execPath)
    if (!fs.existsSync(path.join(exeDir, 'portable.txt'))) return null
    const dir = path.join(exeDir, 'data')
    fs.mkdirSync(dir, { recursive: true })
    return dir
  } catch {
    return null
  }
})()
if (PORTABLE_DATA) {
  try {
    app.setPath('userData', PORTABLE_DATA)
    app.setPath('sessionData', PORTABLE_DATA)
    app.setPath('cache', path.join(PORTABLE_DATA, 'cache'))
  } catch {
    /* ignore */
  }
}

const BOOT_LOG = (() => {
  try {
    const dir = path.dirname(process.execPath)
    const p = path.join(dir, 'zhijian-boot.log')
    fs.appendFileSync(p, '')
    return p
  } catch {
    return path.join(os.tmpdir(), 'zhijian-boot.log')
  }
})()
function boot(msg) {
  try {
    fs.appendFileSync(BOOT_LOG, `[${new Date().toISOString()}] ${msg}\n`)
  } catch {
    /* ignore */
  }
}

process.on('uncaughtException', (e) => boot('uncaught: ' + (e && e.stack ? e.stack : e)))
process.on('unhandledRejection', (e) => boot('unhandled: ' + (e && e.stack ? e.stack : e)))

const DIST = path.join(__dirname, '..', 'dist')
const ICON = path.join(__dirname, '..', 'build', 'icon.png')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

async function proxyFetch(req, res, url) {
  const target = url.searchParams.get('url') || ''
  if (!/^https?:\/\//i.test(target)) {
    res.writeHead(400, { 'Access-Control-Allow-Origin': '*' })
    res.end('invalid target')
    return
  }
  const method = (url.searchParams.get('method') || 'GET').toUpperCase()
  const body = url.searchParams.get('body') || undefined
  try {
    const upstream = await fetch(target, {
      method,
      body: method === 'GET' || method === 'HEAD' ? undefined : body,
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.7',
        Referer: new URL(target).origin + '/',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    })
    const buf = Buffer.from(await upstream.arrayBuffer())
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
      'Content-Length': buf.length,
    })
    res.end(buf)
  } catch (e) {
    res.writeHead(502, { 'Access-Control-Allow-Origin': '*' })
    res.end(String((e && e.message) || e))
  }
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname)
  if (rel === '/' || rel === '') rel = '/index.html'
  let file = path.normalize(path.join(DIST, rel))
  if (!file.startsWith(DIST)) {
    res.writeHead(403)
    res.end('forbidden')
    return
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // SPA 回退
    if (!path.extname(rel)) file = path.join(DIST, 'index.html')
    else {
      res.writeHead(404)
      res.end('not found')
      return
    }
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(500)
      res.end(String(err.message))
      return
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': path.basename(file) === 'index.html' ? 'no-cache' : 'public, max-age=86400',
    })
    res.end(data)
  })
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (url.pathname === '/__fetch') return proxyFetch(req, res, url)
      serveStatic(req, res, url)
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ server, port })
    })
  })
}

let mainWindow = null
let localServer = null

async function createWindow() {
  boot('createWindow dist=' + DIST + ' exists=' + fs.existsSync(path.join(DIST, 'index.html')))
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    dialog.showErrorBox('缺少前端资源', '未找到 dist/index.html，请先执行 npm run build。')
    app.quit()
    return
  }

  const { server, port } = await startServer()
  localServer = server
  boot('server on ' + port)

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#F2F2F7',
    title: '纸间',
    icon: fs.existsSync(ICON) ? ICON : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  })

  Menu.setApplicationMenu(null)
  mainWindow.loadURL(`http://127.0.0.1:${port}/`)
  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => boot('did-fail-load ' + code + ' ' + desc))

  // 允许 Ctrl+Shift+I 打开调试，F11 全屏，Ctrl+R 刷新
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const ctrl = input.control || input.meta
    if (ctrl && input.shift && input.key.toLowerCase() === 'i') {
      mainWindow.webContents.toggleDevTools()
      event.preventDefault()
    } else if (input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
      event.preventDefault()
    } else if (ctrl && input.key.toLowerCase() === 'r') {
      mainWindow.webContents.reload()
      event.preventDefault()
    }
  })

  // 外链用系统浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) {
      event.preventDefault()
      if (/^https?:/i.test(url)) shell.openExternal(url)
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  boot('app ready, version=' + process.versions.electron)
  app.whenReady().then(createWindow).catch((e) => boot('whenReady fail: ' + (e && e.stack ? e.stack : e)))

  app.on('window-all-closed', () => {
    if (localServer) localServer.close()
    app.quit()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}
