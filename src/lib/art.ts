type Palette = {
  from: string
  to: string
  accent: string
  ink: string
  paper: string
}

const PALETTES: Record<string, Palette> = {
  moss: { from: '#1C3A31', to: '#40594A', accent: '#D8C9A3', ink: '#E9E4D6', paper: '#F5F0E3' },
  ember: { from: '#171717', to: '#3A2620', accent: '#C87A43', ink: '#F0E7DB', paper: '#F2EBDF' },
  indigo: { from: '#101B33', to: '#2A3E63', accent: '#93B7D6', ink: '#EEF2F7', paper: '#F2F0E9' },
  clay: { from: '#6E3A2C', to: '#9C5B40', accent: '#F0D9B8', ink: '#FBF3E5', paper: '#F6EDDD' },
  plum: { from: '#3A2030', to: '#6B3A4A', accent: '#E0B2A8', ink: '#F7EBE4', paper: '#F5ECE7' },
}

function uri(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function motif(kind: string, p: Palette): string {
  if (kind === 'mountain') {
    return `<g opacity="0.5">
      <path d="M-40 780 L180 500 L330 690 L470 470 L660 780 Z" fill="${p.accent}" opacity="0.13"/>
      <path d="M-40 830 L150 640 L300 760 L430 600 L660 830 Z" fill="${p.accent}" opacity="0.2"/>
      <path d="M-40 880 L230 740 L420 830 L560 730 L660 820 L660 940 L-40 940 Z" fill="#000" opacity="0.22"/>
      <circle cx="150" cy="420" r="120" fill="${p.accent}" opacity="0.12"/>
      <circle cx="150" cy="420" r="72" fill="${p.accent}" opacity="0.16"/>
    </g>`
  }
  if (kind === 'stars') {
    const stars = Array.from({ length: 48 }, (_, i) => {
      const x = (i * 137) % 560 + 20
      const y = (i * 211) % 620 + 40
      const r = (i % 3) * 0.7 + 0.8
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.ink}" opacity="${0.25 + ((i * 7) % 5) / 12}"/>`
    }).join('')
    return `<g>${stars}
      <ellipse cx="300" cy="610" rx="270" ry="90" fill="none" stroke="${p.accent}" stroke-width="1.5" opacity="0.5" transform="rotate(-18 300 610)"/>
      <circle cx="420" cy="430" r="95" fill="none" stroke="${p.accent}" stroke-width="1.2" opacity="0.45"/>
      <circle cx="420" cy="430" r="140" fill="none" stroke="${p.accent}" stroke-width="0.8" opacity="0.25"/>
      <circle cx="420" cy="430" r="7" fill="${p.accent}"/>
    </g>`
  }
  if (kind === 'window') {
    return `<g opacity="0.35">
      <rect x="80" y="180" width="200" height="300" fill="none" stroke="${p.accent}" stroke-width="2"/>
      <line x1="180" y1="180" x2="180" y2="480" stroke="${p.accent}" stroke-width="1"/>
      <line x1="80" y1="330" x2="280" y2="330" stroke="${p.accent}" stroke-width="1"/>
      ${Array.from({ length: 22 }, (_, i) => `<line x1="${90 + ((i * 61) % 190)}" y1="${195 + ((i * 97) % 260)}" x2="${78 + ((i * 61) % 190)}" y2="${235 + ((i * 97) % 260)}" stroke="${p.accent}" stroke-width="1" opacity="0.5"/>`).join('')}
      <path d="M400 820 Q450 700 470 600 Q500 700 560 820 Z" fill="#000" opacity="0.25"/>
    </g>`
  }
  if (kind === 'bowl') {
    return `<g opacity="0.5">
      <circle cx="300" cy="440" r="180" fill="none" stroke="${p.accent}" stroke-width="1.5"/>
      <path d="M160 500 Q300 640 440 500" fill="none" stroke="${p.accent}" stroke-width="2"/>
      <path d="M200 600 Q300 700 400 600 L380 720 L220 720 Z" fill="${p.accent}" opacity="0.12"/>
      ${Array.from({ length: 4 }, (_, i) => `<path d="M260 ${470 - i * 34} q20 -26 40 0 q20 26 40 0" fill="none" stroke="${p.accent}" stroke-width="1.4" opacity="0.55"/>`).join('')}
    </g>`
  }
  if (kind === 'city') {
    return `<g opacity="0.45">
      ${Array.from({ length: 9 }, (_, i) => {
        const h = 180 + ((i * 83) % 300)
        return `<rect x="${30 + i * 62}" y="${800 - h}" width="46" height="${h}" fill="#000" opacity="${0.18 + (i % 3) * 0.07}"/>
        ${Array.from({ length: Math.floor(h / 60) }, (_, j) => `<rect x="${40 + i * 62 + (j % 2) * 18}" y="${820 - h + j * 60}" width="9" height="12" fill="${p.accent}" opacity="0.5"/>`).join('')}`
      }).join('')}
      <circle cx="480" cy="300" r="100" fill="${p.accent}" opacity="0.12"/>
    </g>`
  }
  return ''
}

export function novelCover(title: string, author: string, paletteKey: keyof typeof PALETTES, motifKind = 'mountain') {
  const p = PALETTES[paletteKey]
  const chars = [...title]
  const step = Math.max(34, Math.min(68, Math.floor(540 / Math.max(1, chars.length))))
  const startY = 150
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${p.from}"/><stop offset="1" stop-color="${p.to}"/>
      </linearGradient>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="0.07"/></feComponentTransfer></filter>
    </defs>
    <rect width="600" height="900" fill="url(#g)"/>
    <rect width="600" height="900" filter="url(#grain)" opacity="0.8"/>
    ${motif(motifKind, p)}
    <rect x="34" y="34" width="532" height="832" rx="2" fill="none" stroke="${p.ink}" stroke-opacity="0.22"/>
    <text x="76" y="92" fill="${p.ink}" opacity="0.6" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="15" letter-spacing="6">纸间藏书</text>
    ${chars
      .map(
        (c, i) =>
          `<text x="472" y="${startY + i * step}" fill="${p.ink}" font-family="Songti SC,STSong,SimSun,serif" font-size="${step - 10}" font-weight="600" text-anchor="middle">${esc(c)}</text>`,
      )
      .join('')}
    <text x="472" y="${startY + chars.length * step + 26}" fill="${p.accent}" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="16" letter-spacing="3" text-anchor="middle">${esc(author)}</text>
    <g transform="translate(70 780)">
      <rect width="58" height="58" rx="6" fill="none" stroke="${p.accent}" stroke-width="1.4"/>
      <text x="29" y="38" text-anchor="middle" fill="${p.accent}" font-size="24" font-family="Songti SC,serif">间</text>
    </g>
    <text x="76" y="866" fill="${p.ink}" opacity="0.42" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="12" letter-spacing="4">LOCAL FIRST READER</text>
  </svg>`)
}

export function comicCover(title: string, author: string, variant: 'rain' | 'sea') {
  const accent = variant === 'rain' ? '#C6543C' : '#3D6E7A'
  const art =
    variant === 'rain'
      ? `<g>
          <circle cx="440" cy="300" r="190" fill="${accent}"/>
          ${Array.from({ length: 46 }, (_, i) => {
            const x = (i * 97) % 620
            const y = 60 + ((i * 137) % 700)
            return `<line x1="${x}" y1="${y}" x2="${x - 26}" y2="${y + 62}" stroke="#17171A" stroke-width="2" opacity="0.38"/>`
          }).join('')}
          <path d="M120 690 q0 -120 120 -120 q120 0 120 120 z" fill="#17171A"/>
          <path d="M80 690 h310" stroke="#17171A" stroke-width="7"/>
          <path d="M390 690 v-190" stroke="#17171A" stroke-width="8"/>
          <path d="M390 500 q-70 -20 -100 40 q60 24 100 10" fill="#17171A"/>
          <g transform="translate(150 590)">
            <circle cx="60" cy="0" r="42" fill="#F4F0E6"/><path d="M18 0 a42 42 0 0 1 84 0" fill="#17171A" opacity="0.2"/>
            <path d="M20 24 q40 34 80 0 l14 92 h-108 z" fill="#17171A"/>
          </g>
          <path d="M0 760 q170 -30 330 0 t330 0" stroke="#17171A" stroke-width="3" fill="none" opacity="0.4"/>
        </g>`
      : `<g>
          <rect x="0" y="300" width="600" height="380" fill="#DCE6E4"/>
          <circle cx="300" cy="470" r="120" fill="#F4F0E6" stroke="${accent}" stroke-width="3"/>
          ${Array.from({ length: 7 }, (_, i) => `<path d="M0 ${490 + i * 26} q150 -20 300 0 t300 0" stroke="${accent}" stroke-width="2" fill="none" opacity="${0.5 - i * 0.05}"/>`).join('')}
          <path d="M420 640 l30 -210 l40 0 l-24 210 z" fill="#17171A" opacity="0.8"/>
          <path d="M0 700 q300 -40 600 0 v200 h-600 z" fill="#17171A"/>
          <path d="M120 160 q40 -60 80 0" stroke="#17171A" stroke-width="2" fill="none"/>
          <circle cx="160" cy="130" r="5" fill="#17171A"/>
        </g>`
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
    <rect width="600" height="900" fill="#F4F0E6"/>
    <g>${art}</g>
    <rect x="0" y="0" width="600" height="900" fill="#17171A" opacity="0.02"/>
    <text x="54" y="120" fill="#17171A" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="24" letter-spacing="10">纸间漫画</text>
    <rect x="0" y="688" width="600" height="212" fill="#F4F0E6"/>
    <line x1="0" y1="688" x2="600" y2="688" stroke="#17171A" stroke-width="3"/>
    <text x="54" y="782" fill="#17171A" font-family="Songti SC,STSong,SimSun,serif" font-size="64" font-weight="700" letter-spacing="3">${esc(title)}</text>
    <text x="58" y="834" fill="#17171A" opacity="0.55" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="17" letter-spacing="3">${esc(author)} · 著</text>
    <rect x="518" y="742" width="54" height="54" fill="${accent}"/>
    <text x="545" y="778" text-anchor="middle" fill="#F4F0E6" font-size="24" font-family="Songti SC,serif">间</text>
  </svg>`)
}

/* ---------------- comic pages ---------------- */

type Scene = 'rain' | 'store' | 'door' | 'cup' | 'umbrella' | 'cat' | 'window' | 'street' | 'letter' | 'beach' | 'lighthouse' | 'sunrise' | 'eye' | 'sea'

function sceneArt(scene: Scene, w: number, h: number, id: string): string {
  const ink = '#1A1A1D'
  const paper = '#F4F0E6'
  const accent = '#C6543C'
  const common = `clip-path="url(#${id})"`
  let inner = ''
  switch (scene) {
    case 'rain':
      inner = `<rect width="${w}" height="${h}" fill="#DDD8CC"/>
        <path d="M0 ${h * 0.78} Q ${w * 0.3} ${h * 0.72} ${w} ${h * 0.8} L ${w} ${h} L 0 ${h} Z" fill="${ink}" opacity="0.9"/>
        ${Array.from({ length: 34 }, (_, i) => {
          const x = (i * 71) % w
          const y = (i * 113) % h
          return `<line x1="${x}" y1="${y}" x2="${x - 18}" y2="${y + 44}" stroke="${ink}" stroke-width="1.6" opacity="0.36"/>`
        }).join('')}
        <g transform="translate(${w * 0.14} ${h * 0.42})">
          <path d="M0 40 q${w * 0.18} -${h * 0.18} ${w * 0.37} 0" fill="${ink}"/>
          <path d="M${w * 0.185} 40 v${h * 0.3}" stroke="${ink}" stroke-width="4"/>
          <circle cx="${w * 0.12}" cy="${h * 0.27}" r="${h * 0.07}" fill="${ink}"/>
          <path d="M${w * 0.08} ${h * 0.37} q${w * 0.045} -${h * 0.08} ${w * 0.09} 0 l${w * 0.02} ${h * 0.1} h-${w * 0.13} z" fill="${ink}"/>
        </g>`
      break
    case 'store':
      inner = `<rect width="${w}" height="${h}" fill="${paper}"/>
        <rect x="${w * 0.08}" y="${h * 0.18}" width="${w * 0.84}" height="${h * 0.52}" fill="#EEF0EC" stroke="${ink}" stroke-width="5"/>
        <rect x="${w * 0.08}" y="${h * 0.18}" width="${w * 0.84}" height="${h * 0.1}" fill="${accent}"/>
        ${Array.from({ length: 10 }, (_, i) => `<rect x="${w * 0.08 + i * w * 0.084}" y="${h * 0.18}" width="${w * 0.042}" height="${h * 0.1}" fill="${paper}" opacity="0.85"/>`).join('')}
        <rect x="${w * 0.16}" y="${h * 0.36}" width="${w * 0.28}" height="${h * 0.34}" fill="${ink}" opacity="0.06"/>
        <line x1="${w * 0.5}" y1="${h * 0.28}" x2="${w * 0.5}" y2="${h * 0.7}" stroke="${ink}" stroke-width="4"/>
        <g><rect x="${w * 0.58}" y="${h * 0.45}" width="${w * 0.26}" height="${h * 0.08}" fill="${ink}" opacity="0.15"/>
        ${[0, 1, 2].map((i) => `<circle cx="${w * 0.63 + i * w * 0.07}" cy="${h * 0.49}" r="${h * 0.02}" fill="${ink}" opacity="0.5"/>`).join('')}</g>
        <circle cx="${w * 0.22}" cy="${h * 0.2}" r="${h * 0.05}" fill="${accent}"/>
        <rect x="0" y="${h * 0.78}" width="${w}" height="${h * 0.22}" fill="${ink}" opacity="0.08"/>
        <path d="M0 ${h * 0.84} H${w}" stroke="${ink}" stroke-width="2" opacity="0.3"/>
        <ellipse cx="${w * 0.36}" cy="${h * 0.91}" rx="${w * 0.14}" ry="${h * 0.018}" fill="${ink}" opacity="0.12"/>
        <ellipse cx="${w * 0.68}" cy="${h * 0.95}" rx="${w * 0.09}" ry="${h * 0.012}" fill="${ink}" opacity="0.1"/>
        ${Array.from({ length: 12 }, (_, i) => `<line x1="${w * 0.1 + i * w * 0.07}" y1="${h * 0.79}" x2="${w * 0.1 + i * w * 0.07}" y2="${h * 0.83}" stroke="${ink}" stroke-width="1" opacity="0.16"/>`).join('')}`
      break
    case 'door':
      inner = `<rect width="${w}" height="${h}" fill="${ink}"/>
        <rect x="${w * 0.16}" y="${h * 0.12}" width="${w * 0.68}" height="${h * 0.8}" fill="${paper}" opacity="0.92"/>
        <rect x="${w * 0.24}" y="${h * 0.2}" width="${w * 0.52}" height="${h * 0.56}" fill="#17171A" opacity="0.08"/>
        <line x1="${w * 0.5}" y1="${h * 0.2}" x2="${w * 0.5}" y2="${h * 0.76}" stroke="${ink}" stroke-width="4"/>
        <circle cx="${w * 0.62}" cy="${h * 0.56}" r="${h * 0.017}" fill="${accent}"/>
        <g transform="translate(${w * 0.44} ${h * 0.38})">
          <circle cx="0" cy="0" r="${h * 0.055}" fill="${ink}"/>
          <path d="M-${h * 0.08} ${h * 0.24} q${h * 0.08} -${h * 0.22} ${h * 0.16} 0 z" fill="${ink}"/>
        </g>
        ${Array.from({ length: 5 }, (_, i) => `<circle cx="${w * 0.32 + i * w * 0.09}" cy="${h * 0.9}" r="3" fill="${paper}" opacity="0.4"/>`).join('')}`
      break
    case 'cup':
      inner = `<rect width="${w}" height="${h}" fill="#E7E1D4"/>
        <circle cx="${w * 0.52}" cy="${h * 0.44}" r="${h * 0.2}" fill="none" stroke="${ink}" stroke-width="2" opacity="0.4"/>
        <path d="M${w * 0.3} ${h * 0.46} h${w * 0.4}" stroke="${ink}" stroke-width="5"/>
        <path d="M${w * 0.34} ${h * 0.46} q${w * 0.03} ${h * 0.22} ${w * 0.16} ${h * 0.22} q${w * 0.13} 0 ${w * 0.16} -${h * 0.22}" fill="none" stroke="${ink}" stroke-width="6"/>
        <path d="M${w * 0.66} ${h * 0.5} q${w * 0.08} 0 ${w * 0.06} ${h * 0.08} q0 ${h * 0.06} -${w * 0.07} ${h * 0.07}" fill="none" stroke="${ink}" stroke-width="5"/>
        ${[0, 1, 2].map((i) => `<path d="M${w * 0.42 + i * w * 0.08} ${h * 0.38} q-14 -26 0 -46 q12 -20 0 -34" fill="none" stroke="${ink}" stroke-width="2.4" opacity="0.4"/>`).join('')}
        <path d="M0 ${h * 0.78} H${w} V${h} H0 Z" fill="${ink}" opacity="0.08"/>`
      break
    case 'umbrella':
      inner = `<rect width="${w}" height="${h}" fill="${paper}"/>
        <path d="M${w * 0.12} ${h * 0.4} q${w * 0.38} -${h * 0.36} ${w * 0.76} 0 z" fill="${ink}"/>
        <path d="M${w * 0.5} ${h * 0.4} v${h * 0.42} q0 ${h * 0.1} -${w * 0.08} ${h * 0.1}" stroke="${ink}" stroke-width="7" fill="none"/>
        <path d="M0 ${h * 0.9} h${w}" stroke="${ink}" stroke-width="3" opacity="0.3"/>
        ${Array.from({ length: 10 }, (_, i) => `<line x1="${(i * 97) % w}" y1="${h * 0.06 + ((i * 53) % h * 0.3)}" x2="${(i * 97) % w - 14}" y2="${h * 0.1 + ((i * 53) % h * 0.3) + 34}" stroke="${ink}" stroke-width="1.4" opacity="0.35"/>`).join('')}`
      break
    case 'cat':
      inner = `<rect width="${w}" height="${h}" fill="#EFEADF"/>
        <rect x="0" y="${h * 0.68}" width="${w}" height="${h * 0.32}" fill="${ink}" opacity="0.9"/>
        <g transform="translate(${w * 0.34} ${h * 0.36})">
          <ellipse cx="${w * 0.15}" cy="${h * 0.2}" rx="${w * 0.17}" ry="${h * 0.15}" fill="${ink}"/>
          <circle cx="${w * 0.03}" cy="${h * 0.04}" r="${h * 0.09}" fill="${ink}"/>
          <path d="M${-w * 0.05} ${h * 0.02} l${w * 0.01} -${h * 0.1} l${w * 0.06} ${h * 0.08} z" fill="${ink}"/>
          <path d="M${w * 0.09} ${-h * 0.03} l${w * 0.03} -${h * 0.1} l${w * 0.05} ${h * 0.1} z" fill="${ink}"/>
          <circle cx="${w * 0.015}" cy="${h * 0.02}" r="3.4" fill="${paper}"/>
          <circle cx="${w * 0.07}" cy="${h * 0.02}" r="3.4" fill="${paper}"/>
          <path d="M${w * 0.16} ${h * 0.23} q${w * 0.12} -${h * 0.07} ${w * 0.18} ${h * 0.02}" stroke="${ink}" stroke-width="5" fill="none"/>
        </g>
        <text x="${w * 0.8}" y="${h * 0.16}" font-size="${h * 0.06}" fill="${accent}" font-family="Songti SC,serif" opacity="0.8">喵</text>`
      break
    case 'window':
      inner = `<rect width="${w}" height="${h}" fill="#DCD6C8"/>
        <rect x="${w * 0.14}" y="${h * 0.1}" width="${w * 0.72}" height="${h * 0.78}" fill="#B9C4C6" stroke="${ink}" stroke-width="7"/>
        <line x1="${w * 0.5}" y1="${h * 0.1}" x2="${w * 0.5}" y2="${h * 0.88}" stroke="${ink}" stroke-width="7"/>
        <line x1="${w * 0.14}" y1="${h * 0.49}" x2="${w * 0.86}" y2="${h * 0.49}" stroke="${ink}" stroke-width="7"/>
        ${Array.from({ length: 40 }, (_, i) => `<line x1="${w * 0.16 + ((i * 67) % w * 0.66)}" y1="${h * 0.12 + ((i * 89) % h * 0.7)}" x2="${w * 0.16 + ((i * 67) % w * 0.66) - 15}" y2="${h * 0.12 + ((i * 89) % h * 0.7) + 40}" stroke="${ink}" stroke-width="1.4" opacity="0.4"/>`).join('')}
        <path d="M0 ${h * 0.88} h${w}" stroke="${ink}" stroke-width="9"/>`
      break
    case 'street':
      inner = `<rect width="${w}" height="${h}" fill="${ink}"/>
        <circle cx="${w * 0.7}" cy="${h * 0.22}" r="${h * 0.14}" fill="${paper}" opacity="0.9"/>
        <path d="M${w * 0.7} ${h * 0.36} v${h * 0.2}" stroke="${paper}" stroke-width="4" opacity="0.6"/>
        ${Array.from({ length: 6 }, (_, i) => `<rect x="${w * 0.04 + i * w * 0.16}" y="${h * 0.46 + (i % 2) * h * 0.05}" width="${w * 0.12}" height="${h * 0.42}" fill="#2B2B31"/>`).join('')}
        <path d="M0 ${h * 0.88} H${w}" stroke="${paper}" stroke-width="2" opacity="0.5"/>
        <g transform="translate(${w * 0.24} ${h * 0.58})" fill="${paper}">
          <circle cx="0" cy="0" r="${h * 0.05}"/>
          <path d="M-${h * 0.07} ${h * 0.26} q${h * 0.07} -${h * 0.2} ${h * 0.14} 0 z"/>
        </g>
        ${Array.from({ length: 3 }, (_, i) => `<rect x="${w * 0.52 - i * 12}" y="${h * 0.31 + i * 22}" width="${w * 0.1}" height="4" fill="${paper}" opacity="0.5"/>`).join('')}`
      break
    case 'letter':
      inner = `<rect width="${w}" height="${h}" fill="#DED7C8"/>
        <g transform="rotate(-7 ${w / 2} ${h / 2})">
          <rect x="${w * 0.2}" y="${h * 0.18}" width="${w * 0.6}" height="${h * 0.64}" fill="${paper}" stroke="${ink}" stroke-width="3"/>
          <path d="M${w * 0.2} ${h * 0.18} l${w * 0.3} ${h * 0.24} l${w * 0.3} -${h * 0.24}" fill="none" stroke="${ink}" stroke-width="3"/>
          <rect x="${w * 0.44}" y="${h * 0.56}" width="${w * 0.12}" height="${h * 0.04}" fill="${accent}" opacity="0.8"/>
          ${[0, 1, 2, 3].map((i) => `<line x1="${w * 0.3}" y1="${h * 0.64 + i * 18}" x2="${w * 0.7}" y2="${h * 0.64 + i * 18}" stroke="${ink}" stroke-width="1.4" opacity="0.25"/>`).join('')}
        </g>
        <path d="M${w * 0.72} ${h * 0.72} q${w * 0.1} ${h * 0.08} ${w * 0.16} 0 q-${w * 0.06} ${h * 0.12} -${w * 0.16} 0" fill="none" stroke="${accent}" stroke-width="3"/>`
      break
    case 'beach':
      inner = `<rect width="${w}" height="${h}" fill="#E9E3D6"/>
        <rect x="0" y="${h * 0.56}" width="${w}" height="${h * 0.44}" fill="#C9D3D2"/>
        ${[0, 1, 2, 3, 4].map((i) => `<path d="M0 ${h * 0.62 + i * h * 0.06} q${w * 0.25} -${h * 0.025} ${w * 0.5} 0 t${w * 0.5} 0" fill="none" stroke="${ink}" stroke-width="1.6" opacity="0.3"/>`).join('')}
        <path d="M0 ${h * 0.86} q${w * 0.5} -${h * 0.06} ${w} 0 v${h * 0.14} h-${w} z" fill="#D8CBB2"/>
        <path d="M${w * 0.58} ${h * 0.68} q${w * 0.05} -${h * 0.09} ${w * 0.1} 0 q-${w * 0.05} ${h * 0.14} -${w * 0.1} 0" fill="${paper}" stroke="${ink}" stroke-width="2"/>
        <circle cx="${w * 0.2}" cy="${h * 0.18}" r="${h * 0.06}" fill="${paper}" opacity="0.8"/>`
      break
    case 'lighthouse':
      inner = `<rect width="${w}" height="${h}" fill="#D7DEDC"/>
        <path d="M0 ${h * 0.7} Q${w * 0.4} ${h * 0.66} ${w} ${h * 0.72} V${h} H0 Z" fill="${ink}" opacity="0.85"/>
        <path d="M${w * 0.62} ${h * 0.72} l${w * 0.02} -${h * 0.3} h${w * 0.06} l${w * 0.02} ${h * 0.3} z" fill="${ink}"/>
        <rect x="${w * 0.615}" y="${h * 0.38}" width="${w * 0.09}" height="${h * 0.05}" fill="${paper}" stroke="${ink}" stroke-width="3"/>
        <path d="M${w * 0.615} ${h * 0.4} l-${w * 0.18} -${h * 0.08} l0 ${h * 0.06} l${w * 0.18} 0" fill="${accent}" opacity="0.7"/>
        <circle cx="${w * 0.66}" cy="${h * 0.15}" r="${h * 0.05}" fill="${paper}" opacity="0.9"/>`
      break
    case 'sunrise':
      inner = `<rect width="${w}" height="${h}" fill="${ink}"/>
        <circle cx="${w * 0.5}" cy="${h * 0.56}" r="${h * 0.2}" fill="${accent}"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="0" y="${h * 0.6 + i * h * 0.06}" width="${w}" height="${h * 0.02}" fill="${ink}"/>`).join('')}
        ${[0, 1, 2, 3].map((i) => `<path d="M0 ${h * 0.7 + i * h * 0.06} q${w * 0.3} -${h * 0.02} ${w * 0.6} 0 t${w * 0.4} 0" stroke="${paper}" stroke-width="1.4" fill="none" opacity="0.35"/>`).join('')}
        <g transform="translate(${w * 0.2} ${h * 0.66})" fill="${ink}">
          <circle cx="0" cy="0" r="${h * 0.045}"/>
          <path d="M-${h * 0.065} ${h * 0.2} q${h * 0.065} -${h * 0.18} ${h * 0.13} 0 z"/>
        </g>`
      break
    case 'eye':
      inner = `<rect width="${w}" height="${h}" fill="${paper}"/>
        <path d="M${w * 0.08} ${h * 0.5} Q${w * 0.5} ${h * 0.08} ${w * 0.92} ${h * 0.5} Q${w * 0.5} ${h * 0.92} ${w * 0.08} ${h * 0.5} Z" fill="none" stroke="${ink}" stroke-width="7"/>
        <circle cx="${w * 0.5}" cy="${h * 0.5}" r="${h * 0.2}" fill="${ink}"/>
        <circle cx="${w * 0.54}" cy="${h * 0.44}" r="${h * 0.05}" fill="${paper}" opacity="0.8"/>
        ${Array.from({ length: 8 }, (_, i) => `<line x1="${w * 0.5}" y1="${h * 0.5}" x2="${w * 0.5 + Math.cos((i / 8) * Math.PI * 2) * w * 0.42}" y2="${h * 0.5 + Math.sin((i / 8) * Math.PI * 2) * h * 0.42}" stroke="${ink}" stroke-width="1" opacity="0.2"/>`).join('')}`
      break
    case 'sea':
      inner = `<rect width="${w}" height="${h}" fill="${ink}"/>
        <circle cx="${w * 0.5}" cy="${h * 0.28}" r="${h * 0.08}" fill="${paper}" opacity="0.9"/>
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M0 ${h * 0.45 + i * h * 0.07} q${w * 0.25} -${h * 0.02} ${w * 0.5} 0 t${w * 0.5} 0" stroke="${paper}" stroke-width="1.6" fill="none" opacity="${0.6 - i * 0.07}"/>`).join('')}
        <path d="M${w * 0.42} ${h * 0.72} l${w * 0.06} -${h * 0.22} l${w * 0.06} ${h * 0.22} z" fill="${paper}" opacity="0.25"/>`
      break
  }
  return `<rect width="${w}" height="${h}" fill="${paper}"/>${inner}`
}

interface PanelLayout {
  x: number
  y: number
  w: number
  h: number
}

const LAYOUTS: PanelLayout[][] = [
  [
    { x: 0, y: 0, w: 0.44, h: 0.42 },
    { x: 0.46, y: 0, w: 0.54, h: 0.42 },
    { x: 0, y: 0.44, w: 1, h: 0.56 },
  ],
  [
    { x: 0, y: 0, w: 1, h: 0.38 },
    { x: 0, y: 0.4, w: 0.5, h: 0.3 },
    { x: 0.52, y: 0.4, w: 0.48, h: 0.3 },
    { x: 0, y: 0.72, w: 1, h: 0.28 },
  ],
  [
    { x: 0, y: 0, w: 0.58, h: 1 },
    { x: 0.6, y: 0, w: 0.4, h: 0.33 },
    { x: 0.6, y: 0.35, w: 0.4, h: 0.3 },
    { x: 0.6, y: 0.67, w: 0.4, h: 0.33 },
  ],
  [
    { x: 0, y: 0, w: 1, h: 0.3 },
    { x: 0, y: 0.32, w: 0.46, h: 0.36 },
    { x: 0.48, y: 0.32, w: 0.52, h: 0.36 },
    { x: 0, y: 0.7, w: 1, h: 0.3 },
  ],
  [
    { x: 0, y: 0, w: 1, h: 0.52 },
    { x: 0, y: 0.54, w: 1, h: 0.46 },
  ],
]

function wrapText(text: string, perLine: number): string[] {
  const lines: string[] = []
  for (let i = 0; i < text.length; i += perLine) lines.push(text.slice(i, i + perLine))
  return lines
}

export interface ComicPageSpec {
  scenes: Scene[]
  caption?: string
  dialogue?: string
  layout?: number
}

export function comicPage(spec: ComicPageSpec, pageNo: number, chapterTitle: string): string {
  const W = 900
  const H = 1350
  const ink = '#1A1A1D'
  const paper = '#F4F0E6'
  const layout = LAYOUTS[(spec.layout ?? pageNo) % LAYOUTS.length]
  const gutter = 16
  const top = 76
  const bottom = 70
  const usableH = H - top - bottom
  const panels = layout
    .map((p, i) => {
      const x = 28 + p.x * (W - 56)
      const y = top + p.y * usableH
      const w = p.w * (W - 56) - gutter
      const h = p.h * usableH - gutter
      const scene = spec.scenes[i % spec.scenes.length]
      const id = `clip-${pageNo}-${i}`
      return `<g>
        <svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" overflow="hidden">${sceneArt(scene, w, h, id)}</svg>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${ink}" stroke-width="4"/>
      </g>`
    })
    .join('')

  const caption = spec.caption
    ? `<g><rect x="42" y="${top + 18}" width="${Math.min(430, spec.caption.length * 19 + 40)}" height="52" fill="${paper}" stroke="${ink}" stroke-width="2"/>
       <text x="60" y="${top + 52}" font-family="Songti SC,STSong,serif" font-size="21" fill="${ink}" letter-spacing="1.5">${esc(spec.caption)}</text></g>`
    : ''

  const dialogue = spec.dialogue
    ? (() => {
        const lines = wrapText(spec.dialogue, 11)
        const bh = lines.length * 34 + 40
        const bx = W - 340
        const by = H - bottom - bh - 28
        return `<g>
          <rect x="${bx}" y="${by}" width="300" height="${bh}" rx="28" fill="${paper}" stroke="${ink}" stroke-width="3"/>
          <path d="M${bx + 70} ${by + bh} l14 30 l30 -30 z" fill="${paper}" stroke="${ink}" stroke-width="3"/>
          ${lines
            .map(
              (l, i) =>
                `<text x="${bx + 22}" y="${by + 44 + i * 34}" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="22" fill="${ink}">${esc(l)}</text>`,
            )
            .join('')}
        </g>`
      })()
    : ''

  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <pattern id="dots-${pageNo}" width="7" height="7" patternUnits="userSpaceOnUse">
        <circle cx="1.6" cy="1.6" r="1.1" fill="${ink}" opacity="0.18"/>
      </pattern>
    </defs>
    <rect width="${W}" height="${H}" fill="${paper}"/>
    <text x="28" y="46" font-family="PingFang SC,sans-serif" font-size="15" letter-spacing="3" fill="${ink}" opacity="0.55">${esc(chapterTitle)}</text>
    <text x="${W - 28}" y="46" text-anchor="end" font-family="PingFang SC,sans-serif" font-size="15" fill="${ink}" opacity="0.55">${String(pageNo).padStart(2, '0')}</text>
    ${panels}
    <rect x="${W - 130}" y="28" width="70" height="30" fill="${ink}" opacity="0.04"/>
    ${caption}
    ${dialogue}
    <text x="28" y="${H - 30}" font-family="PingFang SC,sans-serif" font-size="14" fill="${ink}" opacity="0.45">纸间漫画 · 本地阅读</text>
    <text x="${W - 28}" y="${H - 30}" text-anchor="end" font-family="PingFang SC,sans-serif" font-size="14" fill="${ink}" opacity="0.45">${pageNo}</text>
  </svg>`)
}
