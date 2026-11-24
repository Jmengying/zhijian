import { useEffect, useRef, useState } from 'react'
import { ImagePlus, RotateCcw, Trash2, Type, Volume2 } from 'lucide-react'
import { Sheet, SliderRow, Toggle } from './ui'
import { useStore } from '../store/useStore'
import { DEFAULT_READER } from '../store/useStore'
import { FONT_MAP, type ReaderPalette } from '../lib/readerTheme'
import type { ReaderSettings as RS } from '../types'

const THEMES: { key: RS['theme']; label: string; bg: string; fg: string }[] = [
  { key: 'paper', label: '纸白', bg: '#F6F0E2', fg: '#2C2A26' },
  { key: 'eye', label: '护眼', bg: '#E3EBDD', fg: '#2E3A2C' },
  { key: 'night', label: '夜间', bg: '#1A1C21', fg: '#AFB5C0' },
  { key: 'black', label: '纯黑', bg: '#000000', fg: '#8F949E' },
]

export default function ReaderSettings({
  open,
  onClose,
  variant = 'reader',
  palette,
}: {
  open: boolean
  onClose: () => void
  variant?: 'reader' | 'app'
  palette?: ReaderPalette
}) {
  const s = useStore((st) => st.reader)
  const set = useStore((st) => st.setReader)
  const reset = useStore((st) => st.resetReader)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const imgRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const load = () => setVoices(window.speechSynthesis.getVoices().filter((v) => /zh|cmn|Chinese/i.test(v.lang + v.name)))
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])

  const vars =
    variant === 'reader' && palette
      ? ({
          '--r-bg': palette.bg,
          '--r-text': palette.text,
          '--r-muted': palette.muted,
          '--r-line': palette.line,
          '--r-panel': palette.panel,
          '--r-fill': palette.fill,
          '--r-fill-2': palette.fill2,
          '--r-accent': 'var(--accent)',
        } as React.CSSProperties)
      : ({
          '--r-bg': 'var(--bg-2)',
          '--r-text': 'var(--text)',
          '--r-muted': 'var(--text2)',
          '--r-line': 'var(--sep)',
          '--r-panel': 'var(--card)',
          '--r-fill': 'var(--fill)',
          '--r-fill-2': 'var(--fill-2)',
          '--r-accent': 'var(--accent)',
        } as React.CSSProperties)

  const uploadBg = async (file: File) => {
    try {
      const bmp = await createImageBitmap(file)
      const scale = Math.min(1, 1800 / bmp.width)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bmp.width * scale)
      canvas.height = Math.round(bmp.height * scale)
      canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
      bmp.close()
      set({ bgImage: canvas.toDataURL('image/jpeg', 0.72) })
    } catch {
      /* ignore */
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="阅读设置"
      subtitle="所有偏好都会保存在本机"
      classN="reader-panel"
      style={vars}
    >
      <div className="rset-sec" style={{ paddingTop: 4 }}>
        <div
          style={{
            borderRadius: 12,
            background: 'var(--r-bg)',
            color: 'var(--r-text)',
            padding: '14px 16px',
            fontFamily: FONT_MAP[s.fontFamily] || FONT_MAP.serif,
            fontSize: Math.min(19, s.fontSize),
            lineHeight: s.lineHeight,
            letterSpacing: s.letterSpacing,
            border: '1px solid var(--r-line)',
          }}
        >
          夜色落在书页上，字里行间，都是自己的节奏。
        </div>
      </div>

      <div className="rset-sec">
        <div className="rset-title">翻页</div>
        <div className="seg-line">
          {[
            { v: 'page', label: '翻页' },
            { v: 'scroll', label: '滚动' },
          ].map((x) => (
            <button key={x.v} className={s.mode === x.v ? 'on' : ''} onClick={() => set({ mode: x.v as any })}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="seg-line" style={{ marginTop: 7 }}>
          {[
            { v: 'slide', label: '滑动' },
            { v: 'fade', label: '淡入' },
            { v: 'none', label: '无动画' },
          ].map((x) => (
            <button key={x.v} className={s.transition === x.v ? 'on' : ''} onClick={() => set({ transition: x.v as any })}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rset-sec rset-sliders">
        <div className="rset-title">文字</div>
        <SliderRow label="字号" value={s.fontSize} min={14} max={34} onChange={(v) => set({ fontSize: v })} unit=" px" />
        <SliderRow
          label="行高"
          value={s.lineHeight}
          min={1.3}
          max={2.6}
          step={0.05}
          onChange={(v) => set({ lineHeight: v })}
          format={(v) => v.toFixed(2)}
        />
        <div className="rset-row" style={{ marginTop: 6 }}>
          <span>字体</span>
          <div className="seg-line" style={{ width: 250 }}>
            {[
              { v: 'serif', label: '宋体' },
              { v: 'sans', label: '黑体' },
              { v: 'kai', label: '楷体' },
              { v: 'mono', label: '等宽' },
            ].map((x) => (
              <button key={x.v} className={s.fontFamily === x.v ? 'on' : ''} onClick={() => set({ fontFamily: x.v })}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="rset-row">
          <span>字重</span>
          <div className="seg-line" style={{ width: 250 }}>
            {[
              { v: 300, label: '细' },
              { v: 400, label: '常规' },
              { v: 500, label: '中粗' },
              { v: 600, label: '粗' },
            ].map((x) => (
              <button key={x.v} className={s.fontWeight === x.v ? 'on' : ''} onClick={() => set({ fontWeight: x.v })}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="rset-row">
          <span>对齐</span>
          <div className="seg-line" style={{ width: 250 }}>
            {[
              { v: 'justify', label: '两端' },
              { v: 'left', label: '左对齐' },
              { v: 'center', label: '居中' },
            ].map((x) => (
              <button key={x.v} className={s.align === x.v ? 'on' : ''} onClick={() => set({ align: x.v as any })}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rset-sec rset-sliders">
        <div className="rset-title">排版</div>
        <SliderRow
          label="段间距"
          value={s.paragraphSpacing}
          min={0}
          max={36}
          onChange={(v) => set({ paragraphSpacing: v })}
          unit=" px"
        />
        <SliderRow
          label="首行缩进"
          value={s.indent}
          min={0}
          max={4}
          step={0.5}
          onChange={(v) => set({ indent: v })}
          format={(v) => `${v} 字`}
        />
        <SliderRow
          label="字间距"
          value={s.letterSpacing}
          min={0}
          max={2}
          step={0.1}
          onChange={(v) => set({ letterSpacing: v })}
          format={(v) => v.toFixed(1)}
        />
        <SliderRow label="页边距" value={s.margin} min={12} max={64} onChange={(v) => set({ margin: v })} unit=" px" />
      </div>

      <div className="rset-sec">
        <div className="rset-title">背景与亮度</div>
        <div className="theme-cards">
          {THEMES.map((t) => (
            <button
              key={t.key}
              className={`theme-card ${s.theme === t.key ? 'on' : ''}`}
              style={{ background: t.bg, color: t.fg }}
              onClick={() => set({ theme: t.key })}
            >
              <b>Aa</b>
              {t.label}
            </button>
          ))}
        </div>
        <div className="rset-row" style={{ marginTop: 12 }}>
          <span>自定义背景色</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10.5, color: 'var(--r-muted)' }}>{s.bgColor}</span>
            <label className="rset-color">
              <input
                type="color"
                value={s.bgColor}
                onChange={(e) => set({ bgColor: e.target.value, theme: 'custom' })}
              />
            </label>
          </div>
        </div>
        <div className="rset-row" style={{ marginTop: 8 }}>
          <span>背景图片</span>
          <div className="rset-image">
            {s.bgImage && <div className="rset-image-preview" style={{ backgroundImage: `url(${s.bgImage})` }} />}
            <button className="btn small ghost" onClick={() => imgRef.current?.click()}>
              <ImagePlus size={13} /> {s.bgImage ? '更换' : '上传'}
            </button>
            {s.bgImage && (
              <button className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => set({ bgImage: null })}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>
        <input
          ref={imgRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) uploadBg(f)
            e.target.value = ''
          }}
        />
        <div className="rset-sliders">
          <SliderRow
            label="屏幕亮度"
            value={s.brightness}
            min={0.35}
            max={1}
            step={0.05}
            onChange={(v) => set({ brightness: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
      </div>

      <div className="rset-sec">
        <div className="rset-title">交互</div>
        <div className="rset-row">
          <span>点击翻页区域</span>
          <div className="seg-line" style={{ width: 250 }}>
            {[
              { v: 'three', label: '三栏' },
              { v: 'two', label: '左右' },
              { v: 'right', label: '仅右侧' },
              { v: 'off', label: '关闭' },
            ].map((x) => (
              <button key={x.v} className={s.tapZone === x.v ? 'on' : ''} onClick={() => set({ tapZone: x.v as any })}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="rset-hint">三栏：左侧上一页、中间显隐工具栏、右侧下一页。双击任意位置也可显隐工具栏。</div>
        <div className="rset-sliders" style={{ marginTop: 6 }}>
          <SliderRow
            label="工具栏自动隐藏"
            value={s.autoHide}
            min={0}
            max={15}
            onChange={(v) => set({ autoHide: v })}
            format={(v) => (v === 0 ? '不隐藏' : `${v} 秒`)}
          />
        </div>
        <div className="rset-row">
          <span>屏幕常亮</span>
          <Toggle on={s.keepAwake} onChange={(v) => set({ keepAwake: v })} />
        </div>
        <div className="rset-row">
          <span>显示页脚进度</span>
          <Toggle on={s.showFooter} onChange={(v) => set({ showFooter: v })} />
        </div>
      </div>

      <div className="rset-sec">
        <div className="rset-title">漫画</div>
        <div className="seg-line">
          {[
            { v: 'width', label: '适应宽度' },
            { v: 'height', label: '适应高度' },
            { v: 'original', label: '原始尺寸' },
          ].map((x) => (
            <button key={x.v} className={s.comicFit === x.v ? 'on' : ''} onClick={() => set({ comicFit: x.v as any })}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="rset-hint">滚动模式下所有页面纵向连续排列。</div>
      </div>

      <div className="rset-sec rset-sliders">
        <div className="rset-title">
          <Volume2 size={11} style={{ display: 'inline', marginRight: 4 }} />
          朗读与目标
        </div>
        <SliderRow
          label="语速"
          value={s.ttsRate}
          min={0.5}
          max={2}
          step={0.1}
          onChange={(v) => set({ ttsRate: v })}
          format={(v) => `${v.toFixed(1)}×`}
        />
        <SliderRow
          label="音调"
          value={s.ttsPitch}
          min={0.5}
          max={2}
          step={0.1}
          onChange={(v) => set({ ttsPitch: v })}
          format={(v) => v.toFixed(1)}
        />
        <div className="rset-row">
          <span>语音</span>
          <select
            className="text-input"
            style={{ width: 210, height: 32, padding: '0 8px', fontSize: 11, background: 'var(--r-panel)', color: 'var(--r-text)' }}
            value={s.ttsVoice}
            onChange={(e) => set({ ttsVoice: e.target.value })}
          >
            <option value="">系统默认（中文）</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <SliderRow
          label="每日阅读目标"
          value={s.dailyGoal}
          min={10}
          max={180}
          step={5}
          onChange={(v) => set({ dailyGoal: v })}
          unit=" 分钟"
        />
      </div>

      <div className="rset-actions">
        <button className="btn ghost" onClick={() => reset()}>
          <RotateCcw size={14} /> 恢复默认
        </button>
        <button className="btn primary" onClick={onClose}>
          完成
        </button>
      </div>
      <p className="rset-hint" style={{ marginTop: 12 }}>
        <Type size={11} style={{ display: 'inline', marginRight: 4 }} />
        共 26 项阅读偏好会实时生效并持久保存在本机。
      </p>
    </Sheet>
  )
}
