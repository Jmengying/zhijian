import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { Buffer } from 'node:buffer'

const PORT = Number(process.env.PORT || 4173)
const ROOT = join(process.cwd(), 'dist')
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript; charset=utf-8',
}

async function proxy(req, res, url) {
  const target = url.searchParams.get('url') || ''
  if (!/^https?:\/\//i.test(target)) {
    res.writeHead(400, { 'Access-Control-Allow-Origin': '*' })
    res.end('invalid target')
    return
  }
  try {
    const method = (url.searchParams.get('method') || 'GET').toUpperCase()
    const body = url.searchParams.get('body') || undefined
    const upstream = await fetch(target, {
      method,
      body,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.7',
        Referer: new URL(target).origin + '/',
      },
      redirect: 'follow',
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
    res.end(String(e?.message || e))
  }
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`)
    if (url.pathname === '/__fetch') return proxy(req, res, url)
    let filePath = normalize(join(ROOT, decodeURIComponent(url.pathname)))
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403)
      res.end('forbidden')
      return
    }
    let info = await stat(filePath).catch(() => null)
    if (!info || info.isDirectory()) {
      if (!extname(url.pathname)) filePath = join(ROOT, 'index.html')
      else {
        res.writeHead(404)
        res.end('not found')
        return
      }
    }
    const data = await readFile(filePath)
    res.writeHead(200, {
      'Content-Type': TYPES[extname(filePath)] || 'application/octet-stream',
      'Cache-Control': filePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
    })
    res.end(data)
  } catch (e) {
    res.writeHead(500)
    res.end(String(e))
  }
}).listen(PORT, () => {
  console.log(`纸间已启动： http://localhost:${PORT}`)
  console.log('本地书源代理： /__fetch?url=…')
})
