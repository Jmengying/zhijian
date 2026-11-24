import { BookOpen, Compass, BarChart3, User, Flame, ChevronRight, Library } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { calcStreak, dateKey, fmtDuration } from '../lib/stats'
import type { Page } from '../types-ui'

const NAV: { key: Page; label: string; icon: any }[] = [
  { key: 'library', label: '书架', icon: Library },
  { key: 'discover', label: '书源', icon: Compass },
  { key: 'stats', label: '统计', icon: BarChart3 },
  { key: 'profile', label: '我的', icon: User },
]

export function Sidebar({ onNavigate, className = '' }: { onNavigate?: () => void; className?: string }) {
  const page = useUI((s) => s.page)
  const setPage = useUI((s) => s.setPage)
  const books = useStore((s) => s.books)
  const stats = useStore((s) => s.stats)
  const profile = useStore((s) => s.profile)
  const sources = useStore((s) => s.sources)
  const streak = calcStreak(stats)
  const today = stats[dateKey()]?.seconds || 0

  const go = (key: Page) => {
    setPage(key)
    onNavigate?.()
  }

  return (
    <aside className={`sidebar ${className}`}>
      <div className="brand">
        <div className="brand-mark">
          <BookOpen size={19} strokeWidth={1.9} />
        </div>
        <div>
          <div className="brand-name">纸间</div>
          <span className="brand-sub">LOCAL READER</span>
        </div>
      </div>

      <div className="nav-label">阅读</div>
      <nav className="nav">
        {NAV.map((n) => {
          const Icon = n.icon
          const badge = n.key === 'library' ? books.length : n.key === 'discover' ? sources.length : undefined
          return (
            <button key={n.key} className={`nav-item ${page === n.key ? 'on' : ''}`} onClick={() => go(n.key)}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{n.label}</span>
              {badge !== undefined && badge > 0 && <span className="badge">{badge}</span>}
            </button>
          )
        })}
      </nav>

      <div className="sidebar-foot">
        <button className="streak-card" onClick={() => go('stats')} style={{ textAlign: 'left' }}>
          <div className="streak-top">
            <span>连续阅读</span>
            <Flame size={13} color="var(--accent)" />
          </div>
          <div className="streak-num">
            {streak}
            <span>天</span>
          </div>
          <div className="streak-top" style={{ marginTop: 7 }}>
            <span>今日 {fmtDuration(today, true)}</span>
            <ChevronRight size={12} />
          </div>
        </button>

        <button className="mini-profile" onClick={() => go('profile')}>
          <div className="avatar">
            {profile.avatar ? <img src={profile.avatar} alt="" /> : profile.name.slice(0, 1)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mini-profile-name">{profile.name}</div>
            <div className="mini-profile-sub">本地优先 · 已同步至本机</div>
          </div>
          <ChevronRight size={14} color="var(--text3)" />
        </button>
      </div>
    </aside>
  )
}
