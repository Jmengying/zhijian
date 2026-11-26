import { useMemo } from 'react'
import { BarChart3, Clock, Flame, TrendingUp, Target, BookOpen } from 'lucide-react'
import { useStore } from '../store/useStore'
import { calcStreak, dateKey, fmtDuration, lastNDays, weekLabel } from '../lib/stats'

const PIE_COLORS = ['#B0523C', '#7C8B6F', '#5B7C99', '#C9A227', '#8C6E8F', '#4E8C84', '#A97C5B', '#8A8A8E']

export default function StatsPage() {
  const stats = useStore((s) => s.stats)
  const books = useStore((s) => s.books)
  const reader = useStore((s) => s.reader)

  const days7 = useMemo(() => lastNDays(7), [])
  const days30 = useMemo(() => lastNDays(30), [])
  const values7 = days7.map((d) => Math.round((stats[d]?.seconds || 0) / 60))
  const values30 = days30.map((d) => Math.round((stats[d]?.seconds || 0) / 60))
  const totalSeconds = Object.values(stats).reduce((n, d) => n + d.seconds, 0)
  const activeDays = Object.values(stats).filter((d) => d.seconds > 30).length
  const last30Seconds = days30.reduce((n, d) => n + (stats[d]?.seconds || 0), 0)
  const avg = Math.round((last30Seconds / 30 / 60) * 10) / 10
  const weekSeconds = days7.reduce((n, d) => n + (stats[d]?.seconds || 0), 0)
  const streak = calcStreak(stats)
  const todaySeconds = stats[dateKey()]?.seconds || 0
  const todayMinutes = Math.round(todaySeconds / 60)
  // 按秒计算进度，读几十秒也能看到圆环动起来
  const goalPct = Math.min(100, Math.round((todaySeconds / (Math.max(1, reader.dailyGoal) * 60)) * 100))

  const perBook = useMemo(() => {
    const map: Record<string, number> = {}
    Object.values(stats).forEach((d) => {
      Object.entries(d.books || {}).forEach(([id, sec]) => {
        map[id] = (map[id] || 0) + sec
      })
    })
    const arr = Object.entries(map)
      .map(([id, sec]) => ({
        id,
        sec,
        title: books.find((b) => b.id === id)?.title || '已移除的书',
      }))
      .sort((a, b) => b.sec - a.sec)
    const top = arr.slice(0, 6)
    const rest = arr.slice(6).reduce((n, x) => n + x.sec, 0)
    if (rest > 0) top.push({ id: 'other', sec: rest, title: '其他' })
    return top
  }, [stats, books])
  const pieTotal = perBook.reduce((n, x) => n + x.sec, 0)

  const max7 = Math.max(30, ...values7)
  const barW = 640
  const barH = 150
  const barTop = 16
  const barBottom = barH - 24
  const step = barW / 7
  const barWidth = Math.min(34, step * 0.42)

  const max30 = Math.max(30, ...values30)
  const lineW = 760
  const lineH = 190
  const padL = 26
  const padR = 8
  const lineTop = 12
  const lineBottom = lineH - 26
  const pointX = (i: number) => padL + (i * (lineW - padL - padR)) / Math.max(1, values30.length - 1)
  const pointY = (v: number) => lineBottom - (v / max30) * (lineBottom - lineTop)
  const linePath = values30.map((v, i) => `${i === 0 ? 'M' : 'L'}${pointX(i).toFixed(1)},${pointY(v).toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L${pointX(values30.length - 1)},${lineBottom} L${pointX(0)},${lineBottom} Z`

  let cumulative = 0
  const C = 2 * Math.PI * 52

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>统计</h1>
          <p>所有数据来自本机阅读记录 · 最近 30 天</p>
        </div>
        <div className="head-actions">
          <span className="tag">
            <Flame size={11} /> 连续 {streak} 天
          </span>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">
            <Flame size={12} color="var(--accent)" /> 连续阅读
          </div>
          <div className="stat-value">
            {streak}
            <small>天</small>
          </div>
          <div className="stat-foot">{streak > 0 ? '保持下去，习惯正在生长' : '今天读一页，重新开始'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            <Clock size={12} /> 总阅读时长
          </div>
          <div className="stat-value">
            {Math.floor(totalSeconds / 3600)}
            <small>小时</small>
          </div>
          <div className="stat-foot">
            累计 {totalSeconds < 60 ? (totalSeconds > 0 ? '不到 1' : 0) : Math.round(totalSeconds / 60)} 分钟 · {activeDays} 个阅读日
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            <TrendingUp size={12} /> 日均时长
          </div>
          <div className="stat-value">
            {avg}
            <small>分钟</small>
          </div>
          <div className="stat-foot">按最近 30 天计算</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            <BarChart3 size={12} /> 本周阅读
          </div>
          <div className="stat-value">
            {weekSeconds < 60 ? (weekSeconds > 0 ? '<1' : 0) : Math.round(weekSeconds / 60)}
            <small>分钟</small>
          </div>
          <div className="stat-foot">比上周更专注一点</div>
        </div>
      </div>

      <div className="goal-card">
        <div className="goal-ring">
          <svg width="62" height="62" viewBox="0 0 62 62">
            <circle cx="31" cy="31" r="26" fill="none" stroke="var(--fill)" strokeWidth="5" />
            <circle
              cx="31"
              cy="31"
              r="26"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${(goalPct / 100) * 2 * Math.PI * 26} ${2 * Math.PI * 26}`}
            />
          </svg>
          <span>{goalPct}%</span>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Target size={14} color="var(--accent)" /> 今日阅读目标
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text2)', marginTop: 4 }}>
            已读 {todaySeconds < 60 ? `${Math.max(1, Math.round(todaySeconds))} 秒` : `${todayMinutes} 分钟`}
            ，目标 {reader.dailyGoal} 分钟
            {goalPct >= 100
              ? ' · 已达成，今天很充实。'
              : ` · 还差 ${reader.dailyGoal - todayMinutes > 0 ? `${reader.dailyGoal - todayMinutes} 分钟` : '不到 1 分钟'}`}
          </div>
        </div>
      </div>

      <div className="chart-card">
        <div className="chart-head">
          <h3>最近 7 天</h3>
          <span>单位：分钟 · 峰值 {max7}</span>
        </div>
        <svg className="chart-svg" viewBox={`0 0 ${barW} ${barH}`} preserveAspectRatio="none" style={{ height: 168 }}>
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <line
              key={p}
              x1="0"
              x2={barW}
              y1={barBottom - (barBottom - barTop) * p}
              y2={barBottom - (barBottom - barTop) * p}
              className="chart-grid-line"
            />
          ))}
          {values7.map((v, i) => {
            const h = Math.max(v > 0 ? 3 : 0, ((barBottom - barTop) * v) / max7)
            const x = i * step + (step - barWidth) / 2
            const today = days7[i] === dateKey()
            return (
              <g key={days7[i]}>
                <rect
                  x={x}
                  y={barBottom - h}
                  width={barWidth}
                  height={h}
                  rx={5}
                  className={`chart-bar ${today ? 'today' : ''}`}
                >
                  <title>{`${days7[i]} · ${v} 分钟`}</title>
                </rect>
                {today && v > 0 && (
                  <text x={x + barWidth / 2} y={barBottom - h - 7} textAnchor="middle" className="chart-tooltip">
                    {v}
                  </text>
                )}
                <text x={x + barWidth / 2} y={barH - 6} textAnchor="middle" className="chart-axis">
                  {weekLabel(days7[i])}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="chart-card">
        <div className="chart-head">
          <h3>近 30 天趋势</h3>
          <span>日均 {avg} 分钟 · 峰值 {max30}</span>
        </div>
        <svg className="chart-svg" viewBox={`0 0 ${lineW} ${lineH}`} preserveAspectRatio="none" style={{ height: 200 }}>
          <defs>
            <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <line
              key={p}
              x1={padL}
              x2={lineW - padR}
              y1={lineBottom - (lineBottom - lineTop) * p}
              y2={lineBottom - (lineBottom - lineTop) * p}
              className="chart-grid-line"
            />
          ))}
          <path d={areaPath} className="chart-area" />
          <path d={linePath} className="chart-line" />
          {values30.map((v, i) =>
            i === values30.length - 1 || i % 7 === 0 ? (
              <circle key={i} cx={pointX(i)} cy={pointY(v)} r={i === values30.length - 1 ? 3.2 : 2} className="chart-dot">
                <title>{`${days30[i]} · ${v} 分钟`}</title>
              </circle>
            ) : null,
          )}
          {[0, 7, 14, 21, 29].map((i) => (
            <text key={i} x={pointX(i)} y={lineH - 6} textAnchor="middle" className="chart-axis">
              {days30[i]?.slice(5).replace('-', '/')}
            </text>
          ))}
        </svg>
      </div>

      <div className="chart-card">
        <div className="chart-head">
          <h3>阅读时长分布</h3>
          <span>按书籍</span>
        </div>
        {perBook.length === 0 ? (
          <p className="muted" style={{ fontSize: 12, padding: '20px 0', textAlign: 'center' }}>
            开始阅读后，这里会显示每本书的投入时间。
          </p>
        ) : (
          <div className="pie-wrap">
            <svg width="150" height="150" viewBox="0 0 150 150" style={{ flex: '0 0 auto' }}>
              <circle cx="75" cy="75" r="52" fill="none" stroke="var(--fill)" strokeWidth="18" />
              {perBook.map((b, i) => {
                const frac = pieTotal ? b.sec / pieTotal : 0
                const dash = frac * C
                const el = (
                  <circle
                    key={b.id}
                    cx="75"
                    cy="75"
                    r="52"
                    fill="none"
                    stroke={PIE_COLORS[i % PIE_COLORS.length]}
                    strokeWidth="18"
                    strokeDasharray={`${dash} ${C - dash}`}
                    strokeDashoffset={-cumulative}
                    transform="rotate(-90 75 75)"
                  >
                    <title>{`${b.title} · ${fmtDuration(b.sec)}`}</title>
                  </circle>
                )
                cumulative += dash
                return el
              })}
              <text x="75" y="70" textAnchor="middle" style={{ fontSize: 17, fontWeight: 700, fill: 'var(--text)' }}>
                {Math.round(totalSeconds / 60)}
              </text>
              <text x="75" y="87" textAnchor="middle" style={{ fontSize: 9.5, fill: 'var(--text2)' }}>
                总分钟
              </text>
            </svg>
            <div className="pie-legend">
              {perBook.map((b, i) => (
                <div className="legend-row" key={b.id}>
                  <span className="legend-dot" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="legend-name">{b.title}</span>
                  <span className="legend-pct">{pieTotal ? Math.round((b.sec / pieTotal) * 100) : 0}%</span>
                  <span style={{ color: 'var(--text3)', fontSize: 10.5 }}>{fmtDuration(b.sec, true)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="discover-note">
        <BookOpen size={13} style={{ flex: '0 0 auto', marginTop: 1 }} />
        <span>统计只记录应用在前台且正在阅读的时间，每 10 秒累计一次，数据保存在本机。</span>
      </div>
    </div>
  )
}
