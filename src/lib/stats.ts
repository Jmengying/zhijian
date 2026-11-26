import type { DayStat, Progress } from '../types'

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function lastNDays(n: number): string[] {
  const out: string[] = []
  const today = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    out.push(dateKey(d))
  }
  return out
}

export function calcStreak(stats: Record<string, DayStat>): number {
  let streak = 0
  const today = new Date()
  for (let i = 0; i < 3650; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const s = stats[dateKey(d)]
    if (s && s.seconds > 0) streak++
    else if (i === 0) continue
    else break
  }
  return streak
}

export function fmtDuration(seconds: number, compact = false) {
  if (!seconds || seconds <= 0) return compact ? '0m' : '0 分钟'
  if (seconds < 60) return compact ? '<1m' : '不到 1 分钟'
  const m = Math.round(seconds / 60)
  if (compact) {
    if (m < 60) return `${m}m`
    const h = Math.floor(m / 60)
    return `${h}h ${m % 60}m`
  }
  if (m < 60) return `${m} 分钟`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest ? `${h} 小时 ${rest} 分` : `${h} 小时`
}

export function globalPercent(progress: Progress | undefined, chapterCount: number) {
  if (!progress || chapterCount === 0) return 0
  return Math.min(100, Math.round(((progress.chapterIndex + progress.chapterPercent) / chapterCount) * 100))
}

export function weekLabel(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`)
  return ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
}
