import { useEffect, useRef, useState } from 'react'
import {
  Camera,
  Check,
  ChevronRight,
  Download,
  Flame,
  Globe2,
  HardDrive,
  Info,
  Monitor,
  Moon,
  Palette,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  BarChart3,
  BookOpen,
  Type,
  Database,
  Sparkles,
  Wifi,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { ACCENTS, accentColor } from '../lib/theme'
import { calcStreak, fmtDuration } from '../lib/stats'
import { Confirm, Segmented, Sheet, Toggle } from '../components/ui'
import ReaderSettings from '../components/ReaderSettings'
import type { ThemeMode } from '../types'

export default function Profile() {
  const profile = useStore((s) => s.profile)
  const app = useStore((s) => s.app)
  const reader = useStore((s) => s.reader)
  const books = useStore((s) => s.books)
  const stats = useStore((s) => s.stats)
  const setProfile = useStore((s) => s.setProfile)
  const setApp = useStore((s) => s.setApp)
  const toast = useUI((s) => s.toast)
  const clearLibrary = useStore((s) => s.clearLibrary)
  const restoreDemo = useStore((s) => s.restoreDemo)
  const exportData = useStore((s) => s.exportData)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [proxy, setProxy] = useState(app.proxyUrl)
  const avatarRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)

  const streak = calcStreak(stats)
  const totalMinutes = Math.round(Object.values(stats).reduce((n, d) => n + d.seconds, 0) / 60)

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then((e) => setUsage({ used: e.usage || 0, quota: e.quota || 0 }))
    }
  }, [books.length])

  const uploadAvatar = async (file: File) => {
    try {
      const bmp = await createImageBitmap(file)
      const s = Math.min(bmp.width, bmp.height)
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 256, 256)
      bmp.close()
      setProfile({ avatar: canvas.toDataURL('image/jpeg', 0.86) })
      toast('头像已更新')
    } catch {
      toast('图片处理失败', 'error')
    }
  }

  const doExport = () => {
    const data = exportData()
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `zhijian-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast('阅读数据已导出')
  }

  const doImport = async (file: File) => {
    try {
      const data = JSON.parse(await file.text())
      if (!data || typeof data !== 'object') throw new Error('格式不正确')
      useStore.setState((s) => ({
        profile: { ...s.profile, ...(data.profile || {}) },
        reader: { ...s.reader, ...(data.reader || {}) },
        app: { ...s.app, ...(data.app || {}) },
        progress: data.progress || s.progress,
        bookmarks: data.bookmarks || s.bookmarks,
        stats: data.stats || s.stats,
        groups: data.groups || s.groups,
        sources: data.sources || s.sources,
      }))
      toast('阅读数据已恢复')
    } catch (e: any) {
      toast(`恢复失败：${e?.message || '文件格式错误'}`, 'error')
    }
  }

  const usedMB = usage ? usage.used / 1024 / 1024 : 0
  const quotaMB = usage ? usage.quota / 1024 / 1024 : 0
  const usedPct = quotaMB ? Math.min(100, (usedMB / quotaMB) * 100) : 0

  return (
    <div className="page">
      <div className="profile-hero">
        <button className="avatar profile-avatar" onClick={() => avatarRef.current?.click()} aria-label="更换头像">
          {profile.avatar ? <img src={profile.avatar} alt="" /> : profile.name.slice(0, 1)}
          <span className="edit-dot">
            <Camera size={11} />
          </span>
        </button>
        <div className="profile-info">
          <input
            className="profile-name"
            style={{ background: 'transparent', border: 0, padding: 0, width: '100%' }}
            value={profile.name}
            maxLength={16}
            onChange={(e) => setProfile({ name: e.target.value })}
            aria-label="昵称"
          />
          <input
            className="signature-input"
            value={profile.signature}
            maxLength={60}
            placeholder="写一句签名"
            onChange={(e) => setProfile({ signature: e.target.value })}
          />
          <div className="profile-meta">
            <span>
              <b>{books.length}</b> 本藏书
            </span>
            <span>
              <b>{totalMinutes}</b> 分钟阅读
            </span>
            <span>
              <b>{streak}</b> 天连续
            </span>
          </div>
        </div>
        <input
          ref={avatarRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) uploadAvatar(f)
            e.target.value = ''
          }}
        />
      </div>

      <div className="profile-grid">
        <div>
          <div className="panel">
            <div className="panel-title">
              外观
              <span style={{ fontWeight: 400, fontSize: 10.5, letterSpacing: 0, color: 'var(--text3)' }}>跟随系统或手动切换</span>
            </div>
            <div className="theme-seg">
              {[
                { v: 'light', label: '亮色', icon: Sun },
                { v: 'dark', label: '暗色', icon: Moon },
                { v: 'system', label: '跟随系统', icon: Monitor },
              ].map((t) => {
                const Icon = t.icon
                return (
                  <button key={t.v} className={app.themeMode === t.v ? 'on' : ''} onClick={() => setApp({ themeMode: t.v as ThemeMode })}>
                    <Icon size={13} /> {t.label}
                  </button>
                )
              })}
            </div>
            <div className="panel-title" style={{ marginTop: 20, marginBottom: 10 }}>
              强调色
              <span style={{ fontWeight: 400, fontSize: 10.5, letterSpacing: 0, color: 'var(--text3)' }}>
                {ACCENTS.find((a) => a.key === app.accent)?.label}
              </span>
            </div>
            <div className="accent-grid">
              {ACCENTS.map((a) => (
                <button
                  key={a.key}
                  className={`accent-dot ${app.accent === a.key ? 'on' : ''}`}
                  style={{ background: a.color }}
                  title={a.label}
                  aria-label={a.label}
                  onClick={() => setApp({ accent: a.key })}
                >
                  {app.accent === a.key && <Check size={13} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">阅读偏好</div>
            <div className="set-row" style={{ padding: '10px 0' }} onClick={() => setSettingsOpen(true)}>
              <div className="set-row-icon">
                <Type size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">阅读设置</div>
                <div className="set-row-sub">字号 {reader.fontSize}px · {reader.mode === 'page' ? '翻页' : '滚动'} · 26 项偏好</div>
              </div>
              <ChevronRight size={15} color="var(--text3)" />
            </div>
            <div className="set-row" style={{ padding: '10px 0' }}>
              <div className="set-row-icon">
                <BookOpen size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">每日阅读目标</div>
                <div className="set-row-sub">用于统计页的目标环</div>
              </div>
              <span className="set-row-value">{reader.dailyGoal} 分钟</span>
            </div>
            <div className="set-row" style={{ padding: '10px 0' }}>
              <div className="set-row-icon">
                <Moon size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">屏幕常亮</div>
                <div className="set-row-sub">阅读时保持唤醒</div>
              </div>
              <Toggle on={reader.keepAwake} onChange={(v) => useStore.getState().setReader({ keepAwake: v })} />
            </div>
            <div className="set-row" style={{ padding: '10px 0' }} onClick={() => setSettingsOpen(true)}>
              <div className="set-row-icon">
                <Palette size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">阅读背景</div>
                <div className="set-row-sub">
                  {reader.theme === 'paper' ? '纸白' : reader.theme === 'eye' ? '护眼' : reader.theme === 'night' ? '夜间' : reader.theme === 'black' ? '纯黑' : '自定义'}
                  {reader.bgImage ? ' · 自定义图片' : ''}
                </div>
              </div>
              <ChevronRight size={15} color="var(--text3)" />
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">
              网络代理
              <Wifi size={13} color="var(--text3)" />
            </div>
            <p style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.65, margin: '0 0 10px' }}>
              默认使用纸间内置的本地代理 <code style={{ fontSize: 10 }}>/__fetch?url=</code>（开发服务器与 <code style={{ fontSize: 10 }}>npm run serve</code> 均可用）。部署为静态站点时，请改成你自己的 CORS 代理，支持 <code style={{ fontSize: 10 }}>{'{url}'}</code> 占位符。
            </p>
            <input
              className="text-input"
              placeholder="https://your-proxy/?url="
              value={proxy}
              onChange={(e) => setProxy(e.target.value)}
              onBlur={() => {
                setApp({ proxyUrl: proxy.trim() })
                toast(proxy.trim() ? '代理已保存' : '代理已关闭')
              }}
            />
          </div>

          <div className="panel">
            <div className="panel-title">本地优先</div>
            <div className="note-box">
              <ShieldCheck size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>
                书籍文件、封面、阅读进度、缓存章节、书签与统计全部存放在本机 IndexedDB 与本地存储中。应用不要求登录，也不会上传你的阅读数据。
              </span>
            </div>
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="panel-title">
              存储与备份
              <span style={{ fontWeight: 400, fontSize: 10.5, letterSpacing: 0, color: 'var(--text3)' }}>
                {usage ? `${usedMB.toFixed(1)} MB / ${(quotaMB / 1024).toFixed(1)} GB` : '正在读取'}
              </span>
            </div>
            <div className="storage-bar">
              <span style={{ width: `${Math.max(1.5, usedPct)}%`, background: 'var(--accent)' }} />
            </div>
            <div className="storage-legend">
              <span>
                <i style={{ background: 'var(--accent)' }} />
                书籍与缓存
              </span>
              <span>{books.length} 本</span>
            </div>
            <div className="set-list" style={{ marginTop: 14, background: 'transparent' }}>
              <button className="set-row" style={{ padding: '11px 0' }} onClick={doExport}>
                <div className="set-row-icon">
                  <Download size={15} />
                </div>
                <div className="set-row-main">
                  <div className="set-row-title">导出阅读数据</div>
                  <div className="set-row-sub">进度、书签、统计与偏好（不含书籍文件）</div>
                </div>
                <ChevronRight size={15} color="var(--text3)" />
              </button>
              <button className="set-row" style={{ padding: '11px 0' }} onClick={() => backupRef.current?.click()}>
                <div className="set-row-icon">
                  <Upload size={15} />
                </div>
                <div className="set-row-main">
                  <div className="set-row-title">恢复阅读数据</div>
                  <div className="set-row-sub">从 JSON 备份导入</div>
                </div>
                <ChevronRight size={15} color="var(--text3)" />
              </button>
              <button className="set-row" style={{ padding: '11px 0' }} onClick={() => setRestoreOpen(true)}>
                <div className="set-row-icon">
                  <Sparkles size={15} />
                </div>
                <div className="set-row-main">
                  <div className="set-row-title">载入示例书架</div>
                  <div className="set-row-sub">4 本小说 + 2 本原创漫画</div>
                </div>
              </button>
              <button className="set-row" style={{ padding: '11px 0' }} onClick={() => setClearOpen(true)}>
                <div className="set-row-icon" style={{ color: 'var(--danger)' }}>
                  <Trash2 size={15} />
                </div>
                <div className="set-row-main">
                  <div className="set-row-title" style={{ color: 'var(--danger)' }}>
                    清空本地数据
                  </div>
                  <div className="set-row-sub">删除所有书籍与阅读进度</div>
                </div>
              </button>
            </div>
            <input
              ref={backupRef}
              type="file"
              accept=".json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) doImport(f)
                e.target.value = ''
              }}
            />
          </div>

          <div className="panel">
            <div className="panel-title">关于纸间</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="brand-mark" style={{ width: 44, height: 44, borderRadius: 13, fontFamily: 'var(--serif)', fontSize: 21 }}>
                间
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 650 }}>纸间 · 本地阅读器</div>
                <div style={{ fontSize: 10.5, color: 'var(--text3)', marginTop: 3 }}>Version 1.0.0 · Local First</div>
              </div>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.75, margin: '13px 0 10px' }}>
              为长时间阅读而设计的小说与漫画阅读器。小说支持 EPUB / TXT / MOBI / AZW3 / FB2 / HTML / Markdown / DOCX，漫画支持 PDF / CBZ / CBR / CB7 / CBT / ZIP / RAR / 7Z 与散图文件夹，兼容 Legado 书源规则，阅读进度按百分比恢复。可通过 Capacitor 打包 Android / iOS，通过 Tauri 打包 Windows 桌面端。
            </p>
            <div className="format-tags" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
              {['Android', 'iOS', 'Windows', 'PWA'].map((x) => (
                <span className="tag" key={x}>
                  {x}
                </span>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">书架概览</div>
            <div className="set-row" style={{ padding: '9px 0' }}>
              <div className="set-row-icon">
                <BookOpen size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">藏书</div>
              </div>
              <span className="set-row-value">
                {books.filter((b) => b.type === 'novel').length} 小说 / {books.filter((b) => b.type === 'comic').length} 漫画
              </span>
            </div>
            <div className="set-row" style={{ padding: '9px 0' }}>
              <div className="set-row-icon">
                <BarChart3 size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">阅读时长</div>
              </div>
              <span className="set-row-value">{fmtDuration(totalMinutes * 60, true)}</span>
            </div>
            <div className="set-row" style={{ padding: '9px 0' }}>
              <div className="set-row-icon">
                <Flame size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">连续阅读</div>
              </div>
              <span className="set-row-value">{streak} 天</span>
            </div>
            <div className="set-row" style={{ padding: '9px 0' }}>
              <div className="set-row-icon">
                <Database size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">存储引擎</div>
              </div>
              <span className="set-row-value">IndexedDB</span>
            </div>
          </div>
        </div>
      </div>

      <ReaderSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} variant="app" />

      <Confirm
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={() => {
          clearLibrary()
          toast('本地数据已清空')
        }}
        title="清空全部本地数据？"
        text="所有书籍、封面、阅读进度、书签与阅读统计都会被删除，且无法恢复。建议先导出阅读数据。"
        confirmText="清空"
      />

      <Confirm
        open={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        onConfirm={() => {
          restoreDemo()
          toast('示例书架已载入')
        }}
        title="载入示例书架？"
        text="会添加 4 本小说和 2 本原创漫画，已存在的示例书籍不会重复添加。"
        confirmText="载入"
        danger={false}
      />
    </div>
  )
}
