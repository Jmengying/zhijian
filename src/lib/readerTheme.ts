import type { ReaderSettings } from '../types'

export interface ReaderPalette {
  bg: string
  text: string
  muted: string
  line: string
  panel: string
  fill: string
  fill2: string
}

function luminance(hex: string) {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export function readerPalette(s: ReaderSettings): ReaderPalette {
  if (s.theme === 'paper') {
    return {
      bg: '#F6F0E2',
      text: '#2C2A26',
      muted: '#948A78',
      line: 'rgba(80,70,50,0.12)',
      panel: '#FBF6E9',
      fill: 'rgba(120,105,80,0.1)',
      fill2: 'rgba(120,105,80,0.18)',
    }
  }
  if (s.theme === 'eye') {
    return {
      bg: '#E3EBDD',
      text: '#2E3A2C',
      muted: '#7C8A78',
      line: 'rgba(60,80,55,0.13)',
      panel: '#EDF2E7',
      fill: 'rgba(70,95,65,0.1)',
      fill2: 'rgba(70,95,65,0.18)',
    }
  }
  if (s.theme === 'night') {
    return {
      bg: '#1A1C21',
      text: '#C2C7D1',
      muted: '#6E7480',
      line: 'rgba(255,255,255,0.08)',
      panel: '#22252B',
      fill: 'rgba(255,255,255,0.07)',
      fill2: 'rgba(255,255,255,0.13)',
    }
  }
  if (s.theme === 'black') {
    return {
      bg: '#000000',
      text: '#A6ABB5',
      muted: '#555A64',
      line: 'rgba(255,255,255,0.07)',
      panel: '#141416',
      fill: 'rgba(255,255,255,0.06)',
      fill2: 'rgba(255,255,255,0.11)',
    }
  }
  const dark = luminance(s.bgColor) < 0.4
  return {
    bg: s.bgColor,
    text: dark ? '#E8E6E1' : '#2B2925',
    muted: dark ? '#8E8C87' : '#8D8577',
    line: dark ? 'rgba(255,255,255,0.1)' : 'rgba(60,50,40,0.12)',
    panel: dark ? 'rgba(30,30,32,0.97)' : 'rgba(255,255,255,0.97)',
    fill: dark ? 'rgba(255,255,255,0.08)' : 'rgba(90,80,60,0.08)',
    fill2: dark ? 'rgba(255,255,255,0.14)' : 'rgba(90,80,60,0.16)',
  }
}

export const FONT_MAP: Record<string, string> = {
  serif: "'Songti SC', 'STSong', 'Noto Serif SC', 'SimSun', serif",
  sans: "-apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif",
  kai: "'Kaiti SC', 'STKaiti', 'KaiTi', serif",
  mono: "'SF Mono', 'Cascadia Code', 'Consolas', monospace",
}
