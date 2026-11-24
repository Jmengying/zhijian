import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { Buffer } from 'node:buffer'

function localProxy(): Plugin {
  return {
    name: 'zhijian-local-proxy',
    configureServer(server) {
      server.middlewares.use('/__fetch', async (req, res) => {
        try {
          const u = new URL(req.url || '', 'http://localhost')
          const target = u.searchParams.get('url') || ''
          if (!/^https?:\/\//i.test(target)) {
            res.statusCode = 400
            res.end('invalid target')
            return
          }
          const method = (u.searchParams.get('method') || 'GET').toUpperCase()
          const body = u.searchParams.get('body') || undefined
          const headers: Record<string, string> = {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.7',
            Referer: new URL(target).origin + '/',
          }
          const r = await fetch(target, { method, body, headers, redirect: 'follow' })
          const ab = await r.arrayBuffer()
          res.statusCode = r.status
          res.setHeader('Content-Type', r.headers.get('content-type') || 'application/octet-stream')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Cache-Control', 'no-store')
          res.end(Buffer.from(ab))
        } catch (e: any) {
          res.statusCode = 502
          res.end(String(e?.message || e))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localProxy()],
  server: { port: 5173, host: '0.0.0.0' },
  optimizeDeps: { include: ['@lingo-reader/mobi-parser'] },
  build: { chunkSizeWarningLimit: 1600 }
})
