import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2, Check } from 'lucide-react'
import type { ToastItem } from '../store/useUI'

export function IconButton({
  children,
  label,
  onClick,
  active,
  className = '',
  disabled,
}: {
  children: ReactNode
  label: string
  onClick?: (e: React.MouseEvent) => void
  active?: boolean
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={`icon-btn ${active ? 'is-active' : ''} ${className}`}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className = '',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div className={`segmented ${className}`} style={{ ['--seg-count' as any]: options.length, ['--seg-index' as any]: idx }}>
      <div className="segmented-thumb" />
      {options.map((o) => (
        <button key={o.value} type="button" className={`segmented-item ${o.value === value ? 'is-on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
  classN = '',
  style,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  classN?: string
  style?: React.CSSProperties
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="overlay sheet-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${wide ? 'sheet-wide' : ''} ${classN}`} style={style} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        {(title || subtitle) && (
          <div className="sheet-head">
            <div>
              {title && <h3>{title}</h3>}
              {subtitle && <p>{subtitle}</p>}
            </div>
            <IconButton label="关闭" onClick={onClose}>
              <X size={20} />
            </IconButton>
          </div>
        )}
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  text,
  confirmText = '删除',
  danger = true,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  text: string
  confirmText?: string
  danger?: boolean
}) {
  if (!open) return null
  return createPortal(
    <div className="overlay confirm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="confirm">
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="confirm-actions">
          <button className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button
            className={`btn ${danger ? 'danger' : 'primary'}`}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="toggle-knob" />
    </button>
  )
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  unit,
}: {
  label: ReactNode
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  unit?: string
}) {
  return (
    <label className="slider-row">
      <span className="slider-label">{label}</span>
      <span className="slider-value">{format ? format(value) : `${value}${unit || ''}`}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

export function ProgressBar({ value, thin = false }: { value: number; thin?: boolean }) {
  return (
    <div className={`pbar ${thin ? 'thin' : ''}`}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Cover({
  src,
  title,
  className = '',
  children,
}: {
  src?: string
  title: string
  className?: string
  children?: ReactNode
}) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  return (
    <div className={`cover ${className}`}>
      {src && !broken ? (
        <img src={src} alt={title} loading="lazy" draggable={false} onError={() => setBroken(true)} />
      ) : (
        <div className="cover-fallback">{title.slice(0, 1)}</div>
      )}
      {children}
    </div>
  )
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <Loader2 size={size} className="spin" />
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode
  title: string
  text: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}

export function Toasts({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: string) => void }) {
  return createPortal(
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.type || ''}`} onClick={() => onDismiss(t.id)}>
          {t.type === 'success' ? <Check size={16} /> : t.type === 'error' ? <X size={16} /> : null}
          <span>{t.msg}</span>
        </div>
      ))}
    </div>,
    document.body,
  )
}

export function ColorDots<T extends string>({
  colors,
  value,
  onChange,
}: {
  colors: { value: T; color: string; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="color-dots">
      {colors.map((c) => (
        <button
          key={c.value}
          type="button"
          className={`color-dot ${c.value === value ? 'on' : ''}`}
          style={{ background: c.color }}
          title={c.label}
          aria-label={c.label}
          onClick={() => onChange(c.value)}
        >
          {c.value === value && <Check size={13} strokeWidth={3} />}
        </button>
      ))}
    </div>
  )
}
