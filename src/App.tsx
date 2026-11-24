import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Sidebar } from './components/Sidebar'
import { useStore } from './store/useStore'
import { useUI } from './store/useUI'
import { applyTheme } from './lib/theme'
import { Toasts } from './components/ui'
import Library from './pages/Library'
import Discover from './pages/Discover'
import StatsPage from './pages/Stats'
import Profile from './pages/Profile'
import Reader from './pages/Reader'
import BookDetail from './components/BookDetail'
import ImportSheet from './components/ImportSheet'

export default function App() {
  const initialized = useStore((s) => s.initialized)
  const init = useStore((s) => s.init)
  const mode = useStore((s) => s.app.themeMode)
  const accent = useStore((s) => s.app.accent)
  const profile = useStore((s) => s.profile)
  const page = useUI((s) => s.page)
  const setPage = useUI((s) => s.setPage)
  const readerId = useUI((s) => s.readerId)
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismiss)
  const [navOpen, setNavOpen] = useState(false)

  useEffect(() => {
    init()
  }, [init])

  useEffect(() => {
    applyTheme(mode, accent)
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const fn = () => mode === 'system' && applyTheme(mode, accent)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [mode, accent])

  if (readerId) {
    return (
      <>
        <Reader key={readerId} />
        <Toasts items={toasts} onDismiss={dismiss} />
      </>
    )
  }

  return (
    <div className="app">
      <Sidebar />
      {navOpen && (
        <>
          <div className="drawer-scrim" onClick={() => setNavOpen(false)} />
          <Sidebar className="mobile-open" onNavigate={() => setNavOpen(false)} />
        </>
      )}

      <main className="main">
        <div className="mobile-bar">
          <button className="icon-btn" aria-label="打开导航" onClick={() => setNavOpen(true)}>
            <Menu size={21} />
          </button>
          <button
            className="brand"
            onClick={() => {
              setPage('library')
            }}
          >
            <div className="brand-mark" style={{ width: 28, height: 28 }}>
              <span style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>间</span>
            </div>
            <div>
              <div className="brand-name">纸间</div>
            </div>
          </button>
          <div className="mobile-right">
            <button className="avatar" style={{ width: 30, height: 30, fontSize: 13 }} onClick={() => setPage('profile')}>
              {profile.avatar ? <img src={profile.avatar} alt="" /> : profile.name.slice(0, 1)}
            </button>
          </div>
        </div>

        {!initialized ? (
          <div className="splash">
            <div className="splash-mark">间</div>
            <div className="splash-title">纸间</div>
            <div className="splash-sub">正在整理你的书架…</div>
          </div>
        ) : page === 'library' ? (
          <Library />
        ) : page === 'discover' ? (
          <Discover />
        ) : page === 'stats' ? (
          <StatsPage />
        ) : (
          <Profile />
        )}
      </main>

      <BookDetail />
      <ImportSheet />
      <Toasts items={toasts} onDismiss={dismiss} />
    </div>
  )
}
