import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// 只在真正的浏览器环境注册 Service Worker：
// 原生外壳（Capacitor）与 file:// 下，SW 拦截导航会造成白屏
const isNativeShell =
  typeof window !== 'undefined' && !!(window as any).Capacitor?.isNativePlatform?.()

// 本地预览与桌面版（127.0.0.1）也不需要 SW，避免缓存旧版本
const isLocalHost =
  typeof location !== 'undefined' &&
  /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)

if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeShell && !isLocalHost) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// 通知 index.html 的兜底脚本：页面已正常渲染
;(window as any).__zjReady = true
