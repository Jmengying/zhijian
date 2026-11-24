import type { AccentKey } from '../types'

export const ACCENTS: { key: AccentKey; label: string; color: string }[] = [
  { key: 'ink', label: '墨红', color: '#B0523C' },
  { key: 'ocean', label: '海蓝', color: '#2F6FED' },
  { key: 'forest', label: '松绿', color: '#2E7D62' },
  { key: 'violet', label: '鸢紫', color: '#7A5AF8' },
  { key: 'amber', label: '琥珀', color: '#C1801D' },
  { key: 'rose', label: '莓红', color: '#D14D72' },
  { key: 'teal', label: '青碧', color: '#228B8B' },
  { key: 'graphite', label: '石墨', color: '#5B5B66' },
]

export function accentColor(key: AccentKey) {
  return ACCENTS.find((a) => a.key === key)?.color || '#B0523C'
}

export function applyTheme(mode: 'light' | 'dark' | 'system', accent: AccentKey) {
  const root = document.documentElement
  const dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  root.dataset.theme = dark ? 'dark' : 'light'
  root.style.setProperty('--accent', accentColor(accent))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#F2F2F7')
}
