import JSZip from 'jszip'
import type { Book, Chapter } from '../types'
import { novelCover } from './art'

const EXTRA_EXT = ['.mobi', '.azw', '.azw3', '.fb2', '.html', '.htm', '.xhtml', '.md', '.markdown', '.docx']

export function isExtraNovel(name: string) {
  return EXTRA_EXT.some((e) => name.toLowerCase().endsWith(e))
}

function uid() {
  return `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

const PALETTES = [
  ['moss', 'mountain'],
  ['ember', 'city'],
  ['indigo', 'stars'],
  ['clay', 'bowl'],
  ['plum', 'window'],
] as const

function coverFor(title: string, author: string) {
  const [p, m] = PALETTES[hash(title) % PALETTES.length]
  return novelCover(title, author || '本地导入', p as any, m)
}

function decodeText(buf: ArrayBuffer) {
  const b = new Uint8Array(buf)
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder('utf-8').decode(buf.slice(3))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    try {
      return new TextDecoder('gb18030').decode(buf)
    } catch {
      return new TextDecoder('utf-8').decode(buf)
    }
  }
}

function htmlToText(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,noscript,iframe,svg').forEach((n) => n.remove())
  const out: string[] = []
  doc.body.querySelectorAll('p,h1,h2,h3,h4,blockquote,li,pre,div').forEach((el) => {
    if (el.querySelector('p,div,li,blockquote')) return
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (t) out.push(t)
  })
  if (!out.length) return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim()
  return out.join('\n\n')
}

function baseName(name: string) {
  return name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
}

function blobToDataURL(input: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = reject
    r.readAsDataURL(input)
  })
}

function makeBook(
  title: string,
  author: string,
  format: Book['format'],
  chapters: Chapter[],
  cover: string,
  description: string,
): Book {
  const words = chapters.reduce((n, c) => n + (c.content?.length || 0), 0)
  return {
    id: uid(),
    title,
    author: author || '佚名',
    type: 'novel',
    format,
    cover: cover || coverFor(title, author),
    groupId: null,
    description,
    chapters,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    wordCount: words,
  }
}

/* ------------------------------------------------------------------ */
/* MOBI / AZW / AZW3                                                   */
/* ------------------------------------------------------------------ */

async function importMobi(file: File): Promise<Book> {
  const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase()
  const mod: any = await import('@lingo-reader/mobi-parser')
  let inst: any = null
  const tryKf8First = ext === '.azw3'
  try {
    inst = tryKf8First ? await mod.initKf8File(file) : await mod.initMobiFile(file)
  } catch {
    try {
      inst = tryKf8First ? await mod.initMobiFile(file) : await mod.initKf8File(file)
    } catch {
      throw new Error('MOBI / KF8 解析失败，文件可能已损坏或受 DRM 保护')
    }
  }
  try {
    const meta = inst.getMetadata() || {}
    const title = meta.title || baseName(file.name)
    const author = Array.isArray(meta.author) ? meta.author.filter(Boolean).join('、') : meta.author || '佚名'
    const toc = inst.getToc?.() || []
    const labels = new Map<string, string>()
    const walk = (items: any[]) => {
      for (const it of items || []) {
        try {
          const r = inst.resolveHref?.(it.href)
          if (r?.id && it.label) labels.set(r.id, String(it.label).trim())
        } catch {
          /* ignore */
        }
        if (it.children?.length) walk(it.children)
      }
    }
    walk(toc)

    const spine = inst.getSpine?.() || []
    const chapters: Chapter[] = []
    for (const s of spine) {
      let loaded: any
      try {
        loaded = inst.loadChapter(s.id)
      } catch {
        continue
      }
      if (!loaded?.html) continue
      const text = htmlToText(loaded.html)
      if (!text || text.length < 8) continue
      let heading = ''
      try {
        const doc = new DOMParser().parseFromString(loaded.html, 'text/html')
        heading = (doc.querySelector('h1,h2,h3,title')?.textContent || '').replace(/\s+/g, ' ').trim()
      } catch {
        /* ignore */
      }
      chapters.push({
        title: labels.get(s.id) || heading || `第 ${chapters.length + 1} 节`,
        content: text,
      })
    }
    if (!chapters.length) throw new Error('未能从 MOBI 中提取正文')

    let cover = ''
    try {
      const u = inst.getCoverImage?.()
      if (u) {
        const blob = await fetch(u).then((r) => r.blob())
        cover = await blobToDataURL(blob)
      }
    } catch {
      /* ignore */
    }

    return makeBook(
      title,
      author,
      ext === '.azw3' ? 'AZW3' : 'MOBI',
      chapters,
      cover || coverFor(title, author),
      (meta.description || '').replace(/<[^>]+>/g, '').slice(0, 300) || `Kindle 电子书 · ${chapters.length} 章`,
    )
  } finally {
    try {
      inst?.destroy?.()
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* FB2                                                                 */
/* ------------------------------------------------------------------ */

function tags(root: Element | Document, name: string): Element[] {
  return Array.from(root.getElementsByTagName('*')).filter((el) => el.localName.toLowerCase() === name.toLowerCase())
}

async function importFb2(file: File): Promise<Book> {
  const raw = decodeText(await file.arrayBuffer())
  const doc = new DOMParser().parseFromString(raw, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('FB2 XML 解析失败')
  const titleEl = tags(doc, 'book-title')[0]
  const title = titleEl?.textContent?.trim() || baseName(file.name)
  const authorEl = tags(doc, 'author')[0]
  const author = authorEl
    ? [tags(authorEl, 'first-name')[0]?.textContent, tags(authorEl, 'middle-name')[0]?.textContent, tags(authorEl, 'last-name')[0]?.textContent, tags(authorEl, 'nickname')[0]?.textContent]
        .filter(Boolean)
        .join(' ')
        .trim()
    : '佚名'
  const annotation = tags(doc, 'annotation')[0]?.textContent?.replace(/\s+/g, ' ').trim() || ''

  let cover = ''
  const coverImg = tags(doc, 'coverpage')[0] ? tags(tags(doc, 'coverpage')[0], 'image')[0] : null
  if (coverImg) {
    const href = coverImg.getAttribute('xlink:href') || coverImg.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || ''
    const id = href.replace(/^#/, '')
    const binary = tags(doc, 'binary').find((b) => b.getAttribute('id') === id)
    if (binary) {
      const type = binary.getAttribute('content-type') || 'image/jpeg'
      cover = `data:${type};base64,${(binary.textContent || '').replace(/\s+/g, '')}`
    }
  }

  const chapters: Chapter[] = []
  const body = tags(doc, 'body').find((b) => !b.getAttribute('name'))
  if (body) {
    const sections = Array.from(body.children).filter((el) => el.localName === 'section')
    const pick = (sec: Element) => {
      const paras = tags(sec, 'p')
        .map((p) => (p.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
      return paras.join('\n\n')
    }
    if (sections.length) {
      for (const sec of sections) {
        const titleNode = Array.from(sec.children).find((el) => el.localName === 'title')
        const heading = titleNode?.textContent?.replace(/\s+/g, ' ').trim() || `第 ${chapters.length + 1} 节`
        const content = pick(sec)
        if (content) chapters.push({ title: heading, content })
      }
    }
    if (!chapters.length) {
      const text = tags(body, 'p')
        .map((p) => (p.textContent || '').trim())
        .filter(Boolean)
        .join('\n\n')
      if (text) chapters.push({ title: title, content: text })
    }
  }
  if (!chapters.length) throw new Error('未能从 FB2 中提取正文')
  return makeBook(title, author, 'FB2', chapters, cover, annotation || `FB2 · ${chapters.length} 章`)
}

/* ------------------------------------------------------------------ */
/* HTML / Markdown / DOCX                                              */
/* ------------------------------------------------------------------ */

async function importHtml(file: File): Promise<Book> {
  const raw = decodeText(await file.arrayBuffer())
  const doc = new DOMParser().parseFromString(raw, 'text/html')
  const title = (doc.querySelector('title')?.textContent || doc.querySelector('h1')?.textContent || baseName(file.name)).trim()
  const author = doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() || '佚名'
  doc.querySelectorAll('script,style,nav,header,footer,noscript,iframe').forEach((n) => n.remove())
  const blocks = Array.from(doc.body.querySelectorAll('h1,h2,h3,p,li,blockquote,pre'))
  const chapters: Chapter[] = []
  let currentTitle = '正文'
  let buf: string[] = []
  const flush = () => {
    const content = buf.join('\n\n').trim()
    if (content) chapters.push({ title: currentTitle, content })
    buf = []
  }
  for (const el of blocks) {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    if (/^H[123]$/.test(el.tagName) && text.length < 80) {
      if (buf.length) flush()
      currentTitle = text
    } else {
      buf.push(text)
    }
  }
  flush()
  if (!chapters.length) {
    const text = (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim()
    if (text) chapters.push({ title, content: text })
  }
  if (!chapters.length) throw new Error('这个 HTML 文件里没有可读正文')
  return makeBook(title, author, 'HTML', chapters, coverFor(title, author), `HTML 网页 · ${chapters.length} 章`)
}

function stripMarkdown(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[^\n]*\n?/g, ''))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~`#]/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

async function importMarkdown(file: File): Promise<Book> {
  const raw = decodeText(await file.arrayBuffer())
  const first = raw.match(/^\s*#\s+(.+)$/m)
  const title = (first?.[1] || baseName(file.name)).trim()
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  const chapters: { title: string; body: string[] }[] = []
  let current: { title: string; body: string[] } = { title: '正文', body: [] }
  for (const line of lines) {
    const h = line.match(/^\s{0,2}(#{1,2})\s+(.+?)\s*#*\s*$/)
    if (h) {
      if (current.body.join('\n').trim()) chapters.push(current)
      current = { title: h[2].trim(), body: [] }
    } else {
      current.body.push(line)
    }
  }
  if (current.body.join('\n').trim()) chapters.push(current)
  const result = chapters
    .map((c) => ({ title: c.title, content: stripMarkdown(c.body.join('\n')) }))
    .filter((c) => c.content.trim())
  if (!result.length) throw new Error('Markdown 文件没有正文')
  const author = (raw.match(/^(?:author|作者)\s*[:：]\s*(.+)$/im)?.[1] || '佚名').trim()
  return makeBook(title, author, 'MD', result, coverFor(title, author), `Markdown · ${result.length} 章`)
}

async function importDocx(file: File): Promise<Book> {
  const zip = await JSZip.loadAsync(file)
  const docFile = zip.file('word/document.xml')
  if (!docFile) throw new Error('DOCX 缺少 word/document.xml')
  const xml = await docFile.async('string')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('DOCX 文档解析失败')

  let title = baseName(file.name)
  let author = '佚名'
  const coreFile = zip.file('docProps/core.xml')
  if (coreFile) {
    const core = new DOMParser().parseFromString(await coreFile.async('string'), 'application/xml')
    title = tags(core, 'title')[0]?.textContent?.trim() || title
    author = tags(core, 'creator')[0]?.textContent?.trim() || author
  }

  const paras = tags(doc, 'p')
  const chapters: Chapter[] = []
  let currentTitle = ''
  let buf: string[] = []
  const flush = () => {
    const content = buf.join('\n\n').trim()
    if (content) chapters.push({ title: currentTitle || `第 ${chapters.length + 1} 章`, content })
    buf = []
  }
  const headingRe = /^(第[零一二三四五六七八九十百千万两0-9]+[章节回卷篇部集]|Chapter\s+\d+|序章|楔子|引子|尾声|后记|番外)/
  for (const p of paras) {
    const text = tags(p, 't')
      .map((t) => t.textContent || '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
    if (!text) continue
    const style = (tags(p, 'pStyle')[0]?.getAttribute('w:val') || '').toLowerCase()
    const isHeading = /heading|标题|^title/.test(style) || (headingRe.test(text) && text.length < 50)
    if (isHeading) {
      flush()
      currentTitle = text
    } else {
      buf.push(text)
    }
  }
  flush()
  if (!chapters.length) throw new Error('DOCX 中没有可读正文')
  if (chapters[0].title === '第 1 章' && title) chapters[0].title = title
  return makeBook(title, author, 'DOCX', chapters, coverFor(title, author), `Word 文档 · ${chapters.length} 章`)
}

/* ------------------------------------------------------------------ */

export async function importNovelExtra(file: File): Promise<Book> {
  const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase()
  if (ext === '.mobi' || ext === '.azw' || ext === '.azw3') return importMobi(file)
  if (ext === '.fb2') return importFb2(file)
  if (['.html', '.htm', '.xhtml'].includes(ext)) return importHtml(file)
  if (['.md', '.markdown'].includes(ext)) return importMarkdown(file)
  if (ext === '.docx') return importDocx(file)
  throw new Error(`暂不支持 ${ext}`)
}
