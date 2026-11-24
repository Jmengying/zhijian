import JSZip from 'jszip'
import type { Book, Chapter, ChapterImage } from '../types'
import { comicCover, novelCover } from './art'
import { importNovelExtra, isExtraNovel } from './moreFormats'

const COVER_PALETTES: Array<[string, string]> = [
  ['moss', 'mountain'],
  ['ember', 'city'],
  ['indigo', 'stars'],
  ['clay', 'bowl'],
  ['plum', 'window'],
]

function uid() {
  return `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function naturalSort(a: string, b: string) {
  return a.localeCompare(b, 'zh-CN', { numeric: true, sensitivity: 'base' })
}

function baseName(name: string) {
  return name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
}

function mimeFor(path: string) {
  const ext = path.split('.').pop()?.toLowerCase()
  if (ext === 'svg') return 'image/svg+xml'
  if (ext === 'png') return 'image/png'
  if (ext === 'gif') return 'image/gif'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'avif') return 'image/avif'
  if (ext === 'bmp') return 'image/bmp'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  return 'application/octet-stream'
}

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = reject
    r.readAsDataURL(blob)
  })
}

function resolvePath(base: string, rel: string) {
  const clean = decodeURIComponent(rel.split('#')[0])
  const parts = (base ? base.split('/') : []).filter(Boolean)
  for (const seg of clean.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return parts.join('/')
}

function dirName(path: string) {
  return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
}

function htmlToText(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,noscript,svg,img').forEach((n) => n.remove())
  const out: string[] = []
  doc.body.querySelectorAll('p,h1,h2,h3,h4,blockquote,li,div').forEach((el) => {
    if (el.querySelector('p,div,li')) return
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (t) out.push(t)
  })
  if (!out.length) {
    const t = (doc.body.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
    return t
  }
  return out.join('\n\n')
}

/* ------------------------------------------------------------------ */
/* TXT                                                                 */
/* ------------------------------------------------------------------ */

export function decodeTextBuffer(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(buf.slice(3))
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

const CHAPTER_RE =
  /^[\s\u3000]*((?:第[零一二三四五六七八九十百千万两0-9]+[章节回卷篇部集])|(?:Chapter\s+\d+)|(?:序章|楔子|引子|尾声|后记|终章|番外[^\n]{0,18}))[^\n]{0,40}$/gm

export function splitTxtChapters(text: string): Chapter[] {
  const normalized = text.replace(/\r\n?/g, '\n').replace(/\u3000/g, '  ').trim()
  const marks: { index: number; title: string; bodyStart: number }[] = []
  let m: RegExpExecArray | null
  CHAPTER_RE.lastIndex = 0
  while ((m = CHAPTER_RE.exec(normalized))) {
    marks.push({ index: m.index, title: m[0].trim(), bodyStart: m.index + m[0].length })
  }
  const chapters: Chapter[] = []
  if (marks.length >= 2) {
    if (marks[0].index > 30) {
      const pre = normalized.slice(0, marks[0].index).trim()
      if (pre) chapters.push({ title: '前言', content: pre })
    }
    marks.forEach((mark, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].index : normalized.length
      const body = normalized.slice(mark.bodyStart, end).trim()
      chapters.push({ title: mark.title.replace(/^[\s\u3000]+/, ''), content: body })
    })
  }
  if (!chapters.length) {
    const paras = normalized.split(/\n\s*\n/).filter((p) => p.trim())
    let buf: string[] = []
    let len = 0
    let idx = 1
    for (const p of paras) {
      buf.push(p)
      len += p.length
      if (len > 2400) {
        chapters.push({ title: `第 ${idx} 节`, content: buf.join('\n\n') })
        idx++
        buf = []
        len = 0
      }
    }
    if (buf.length) chapters.push({ title: chapters.length ? `第 ${idx} 节` : '正文', content: buf.join('\n\n') })
  }
  if (!chapters.length) chapters.push({ title: '正文', content: normalized || '（空文件）' })
  return chapters
}

async function importTxt(file: File): Promise<Book> {
  const content = decodeTextBuffer(await file.arrayBuffer())
  const title = baseName(file.name) || '未命名文本'
  const chapters = splitTxtChapters(content)
  const [p, m] = COVER_PALETTES[hash(title) % COVER_PALETTES.length]
  return {
    id: uid(),
    title,
    author: '未知作者',
    type: 'novel',
    format: 'TXT',
    cover: novelCover(title, 'TXT · 本地', p as any, m),
    groupId: null,
    description: `本地 TXT 文本 · ${chapters.length} 章 · ${content.length.toLocaleString()} 字`,
    chapters,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    wordCount: content.length,
  }
}

/* ------------------------------------------------------------------ */
/* EPUB                                                                */
/* ------------------------------------------------------------------ */

function epubBodyText(body: HTMLElement): string {
  const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'FIGURE', 'FIGCAPTION', 'TABLE', 'TR', 'TD', 'TH'])
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return node.textContent || ''
    if (node.nodeType !== 1) return ''
    const el = node as HTMLElement
    const tag = el.tagName
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME'].includes(tag)) return ''
    if (tag === 'BR') return '\n'
    if (el.classList?.contains('zj-img-token')) return `\n\n${el.textContent || ''}\n\n`
    const inner = Array.from(el.childNodes).map(walk).join('')
    if (BLOCK.has(tag)) return `\n\n${inner}\n\n`
    return inner
  }
  return walk(body)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function importEpub(file: File): Promise<Book> {
  const zip = await JSZip.loadAsync(file)
  let opfPath = ''
  const container = zip.file('META-INF/container.xml')
  if (container) {
    const xml = await container.async('string')
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    opfPath = doc.querySelector('rootfile')?.getAttribute('full-path') || ''
  }
  if (!opfPath) {
    const candidate = Object.keys(zip.files).find((f) => f.endsWith('.opf'))
    if (!candidate) throw new Error('EPUB 缺少 OPF 文件')
    opfPath = candidate
  }
  const opfRaw = await zip.file(opfPath)!.async('string')
  const opf = new DOMParser().parseFromString(opfRaw, 'application/xml')
  const base = dirName(opfPath)

  const txt = (tag: string) => {
    const el = opf.getElementsByTagName(`dc:${tag}`)[0] || opf.getElementsByTagNameNS('*', tag)[0]
    return el?.textContent?.trim() || ''
  }
  const title = txt('title') || baseName(file.name)
  const author = txt('creator') || '佚名'
  const descRaw = txt('description')
  const description = descRaw ? descRaw.replace(/<[^>]+>/g, '').slice(0, 300) : ''

  const manifest = new Map<string, { href: string; type: string; props: string }>()
  opf.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id') || ''
    manifest.set(id, {
      href: resolvePath(base, item.getAttribute('href') || ''),
      type: item.getAttribute('media-type') || '',
      props: item.getAttribute('properties') || '',
    })
  })

  let cover = ''
  const coverMeta = Array.from(opf.querySelectorAll('metadata > meta')).find((m) => m.getAttribute('name') === 'cover')
  const coverId = coverMeta?.getAttribute('content')
  let coverHref = coverId ? manifest.get(coverId)?.href : ''
  if (!coverHref) coverHref = Array.from(manifest.values()).find((m) => m.props.includes('cover-image'))?.href || ''
  if (coverHref && zip.file(coverHref)) {
    const buf = await zip.file(coverHref)!.async('arraybuffer')
    const blob = new Blob([buf], { type: mimeFor(coverHref) })
    cover = await blobToDataURL(blob)
  }

  // TOC
  const toc = new Map<string, string>()
  const navItem = Array.from(manifest.values()).find((m) => m.props.includes('nav'))
  if (navItem && zip.file(navItem.href)) {
    const navDoc = new DOMParser().parseFromString(await zip.file(navItem.href)!.async('string'), 'text/html')
    navDoc.querySelectorAll('nav a[href]').forEach((a) => {
      const href = resolvePath(dirName(navItem.href), a.getAttribute('href') || '')
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim()
      if (href && label && !toc.has(href)) toc.set(href, label)
    })
  }
  if (!toc.size) {
    const ncx = Object.keys(zip.files).find((f) => f.endsWith('.ncx'))
    if (ncx) {
      const ncxDoc = new DOMParser().parseFromString(await zip.file(ncx)!.async('string'), 'application/xml')
      ncxDoc.querySelectorAll('navPoint').forEach((p) => {
        const href = resolvePath(dirName(ncx), p.querySelector('content')?.getAttribute('src') || '')
        const label = p.querySelector('navLabel')?.textContent?.replace(/\s+/g, ' ').trim() || ''
        if (href && label && !toc.has(href)) toc.set(href, label)
      })
    }
  }

  const spineIds = Array.from(opf.querySelectorAll('spine > itemref')).map((i) => i.getAttribute('idref') || '')
  const chapters: Chapter[] = []
  for (const id of spineIds) {
    const item = manifest.get(id)
    if (!item || !item.type.includes('html')) continue
    const entry = zip.file(item.href)
    if (!entry) continue
    const raw = await entry.async('string')
    const doc = new DOMParser().parseFromString(raw, 'text/html')
    doc.querySelectorAll('script,style,nav').forEach((n) => n.remove())

    const images: ChapterImage[] = []
    const imageIds = new Map<string, string>()
    const addImage = async (srcAttr: string | null, alt = ''): Promise<string> => {
      if (!srcAttr) return ''
      const src = srcAttr.trim()
      if (/^data:image\//i.test(src)) {
        const id = `img-${chapters.length}-${images.length}`
        images.push({ id, src, alt })
        return id
      }
      if (!src || /^(https?:|blob:)/i.test(src)) return ''
      const path = resolvePath(dirName(item.href), src.split(/[?#]/)[0])
      if (imageIds.has(path)) return imageIds.get(path)!
      let target = zip.file(path)
      if (!target) target = zip.file(src.split(/[?#]/)[0])
      if (!target) {
        const base = path.split('/').pop()?.toLowerCase()
        const found = Object.keys(zip.files).find((n) => n.toLowerCase().endsWith('/' + base) || n.toLowerCase() === base)
        if (found) target = zip.file(found)
      }
      if (!target) return ''
      try {
        const buf = await target.async('arraybuffer')
        const blob = new Blob([buf], { type: mimeFor(path) })
        const data = blob.size <= 620 * 1024 ? await blobToDataURL(blob) : await normalizeImage(blob)
        const id = `img-${chapters.length}-${images.length}`
        images.push({ id, src: data, alt: alt.replace(/\s+/g, ' ').trim() })
        imageIds.set(path, id)
        return id
      } catch {
        return ''
      }
    }

    for (const img of Array.from(doc.querySelectorAll('img'))) {
      const id = await addImage(img.getAttribute('src') || img.getAttribute('data-src'), img.getAttribute('alt') || img.getAttribute('title') || '')
      if (!id) {
        img.remove()
        continue
      }
      const token = doc.createElement('span')
      token.className = 'zj-img-token'
      token.textContent = `[[zjimg:${id}]]`
      img.replaceWith(token)
    }
    for (const svg of Array.from(doc.querySelectorAll('svg'))) {
      const imageEl = svg.querySelector('image')
      const href = imageEl?.getAttribute('xlink:href') || imageEl?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || imageEl?.getAttribute('href')
      const id = await addImage(href || '', imageEl?.getAttribute('alt') || '')
      if (id) {
        const token = doc.createElement('span')
        token.className = 'zj-img-token'
        token.textContent = `[[zjimg:${id}]]`
        svg.replaceWith(token)
      } else svg.remove()
    }

    let text = epubBodyText(doc.body)
    if (!text || (text.length < 20 && images.length === 0)) continue
    const heading = doc.querySelector('h1,h2,h3,title')?.textContent?.replace(/\s+/g, ' ').trim() || ''
    const chapterTitle = toc.get(item.href) || heading || `第 ${chapters.length + 1} 节`
    // 正文首行常与章节标题重复，去掉一次
    const firstBreak = text.indexOf('\n\n')
    const firstLine = (firstBreak >= 0 ? text.slice(0, firstBreak) : text).trim()
    if (heading && firstLine === heading) {
      text = (firstBreak >= 0 ? text.slice(firstBreak + 2) : '').trim()
    }
    chapters.push({
      title: chapterTitle,
      content: text,
      ...(images.length ? { images } : {}),
    })
  }
  if (!chapters.length) throw new Error('未能从 EPUB 中提取正文')

  const [p, m] = COVER_PALETTES[hash(title) % COVER_PALETTES.length]
  const words = chapters.reduce((sum, c) => sum + (c.content?.length || 0), 0)
  const imageCount = chapters.reduce((sum, c) => sum + (c.images?.length || 0), 0)
  return {
    id: uid(),
    title,
    author,
    type: 'novel',
    format: 'EPUB',
    cover: cover || novelCover(title, author, p as any, m),
    groupId: null,
    description: description || `EPUB · ${chapters.length} 章${imageCount ? ` · ${imageCount} 张插画` : ''}`,
    chapters,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    wordCount: words,
  }
}

/* ------------------------------------------------------------------ */
/* Images → comic                                                      */
/* ------------------------------------------------------------------ */

const IMAGE_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i

async function normalizeImage(blob: Blob): Promise<string> {
  try {
    const bmp = await createImageBitmap(blob)
    const maxW = 1600
    const scale = Math.min(1, maxW / bmp.width)
    if (scale < 1) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bmp.width * scale)
      canvas.height = Math.round(bmp.height * scale)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
      bmp.close()
      return canvas.toDataURL('image/jpeg', 0.86)
    }
    bmp.close()
    return await blobToDataURL(blob)
  } catch {
    return await blobToDataURL(blob)
  }
}

type ComicFormat = 'CBZ' | 'ZIP' | 'CBR' | 'CB7' | 'CBT' | 'RAR' | '7Z' | '图片'

async function buildComic(
  title: string,
  author: string,
  format: ComicFormat,
  groups: { name: string; files: { path: string; blob: Blob }[] }[],
  coverFallback: string,
): Promise<Book> {
  const chapters: Chapter[] = []
  for (const g of groups) {
    const sorted = [...g.files].sort((a, b) => naturalSort(a.path, b.path))
    const pages: string[] = []
    for (const f of sorted) pages.push(await normalizeImage(f.blob))
    if (pages.length) chapters.push({ title: g.name, pages })
  }
  if (!chapters.length) throw new Error('压缩包中未找到图片')
  const pages = chapters[0].pages || []
  const total = chapters.reduce((n, c) => n + (c.pages?.length || 0), 0)
  return {
    id: uid(),
    title,
    author,
    type: 'comic',
    format,
    cover: pages[0] || coverFallback,
    groupId: null,
    description: `${format} 漫画 · ${chapters.length} 话 · 共 ${total} 页`,
    chapters,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

async function importZipComic(file: File, format: 'CBZ' | 'ZIP'): Promise<Book> {
  const zip = await JSZip.loadAsync(file)
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir && IMAGE_RE.test(n)).sort(naturalSort)
  if (!names.length) {
    // 兼容 FB2.zip / TXT.zip 等把小说打包成 ZIP 的情况
    const novelEntry = Object.keys(zip.files).find((n) => !zip.files[n].dir && /\.(fb2|txt|html?|xhtml|md|docx|epub)$/i.test(n))
    if (novelEntry) {
      const buf = await zip.files[novelEntry].async('arraybuffer')
      const inner = new File([buf], novelEntry.split('/').pop() || 'book.txt')
      return importLocalFile(inner)
    }
    throw new Error(`${format} 中没有图片或可读文档`)
  }
  const groupsMap = new Map<string, { path: string; blob: Blob }[]>()
  for (const name of names) {
    const dir = dirName(name) || ''
    const blob = await zip.files[name].async('blob')
    if (!groupsMap.has(dir)) groupsMap.set(dir, [])
    groupsMap.get(dir)!.push({ path: name, blob })
  }
  const groups = Array.from(groupsMap.entries())
    .sort((a, b) => naturalSort(a[0], b[0]))
    .map(([dir, files], i) => ({ name: dir ? baseName(dir) || `第 ${i + 1} 话` : groupsMap.size > 1 ? `第 ${i + 1} 话` : '全一话', files }))
  const title = baseName(file.name) || '未命名漫画'
  return buildComic(title, '佚名', format, groups, comicCover(title, '本地漫画', 'rain'))
}

function flattenArchive(obj: any, out: { path: string; blob: Blob }[], prefix = '') {
  for (const key of Object.keys(obj || {})) {
    const v = obj[key]
    if (v instanceof File || v instanceof Blob) out.push({ path: `${prefix}${key}`, blob: v })
    else if (v && typeof v === 'object') flattenArchive(v, out, `${prefix}${key}/`)
  }
}

async function importArchiveComic(file: File, format: 'CBR' | 'CB7' | 'CBT' | 'RAR' | '7Z'): Promise<Book> {
  const { Archive } = await import('libarchive.js')
  Archive.init({ workerUrl: `${import.meta.env.BASE_URL}libarchive/worker-bundle.js` })
  const archive = await Archive.open(file)
  const extracted = await archive.extractFiles()
  const flat: { path: string; blob: Blob }[] = []
  flattenArchive(extracted, flat)
  const images = flat.filter((f) => IMAGE_RE.test(f.path)).sort((a, b) => naturalSort(a.path, b.path))
  if (!images.length) throw new Error(`${format} 中没有可识别的图片`)
  const title = baseName(file.name) || '未命名漫画'
  const map = new Map<string, { path: string; blob: Blob }[]>()
  for (const f of images) {
    const d = dirName(f.path) || ''
    if (!map.has(d)) map.set(d, [])
    map.get(d)!.push(f)
  }
  const groups = Array.from(map.entries())
    .sort((a, b) => naturalSort(a[0], b[0]))
    .map(([d, files], i) => ({ name: d ? baseName(d) || `第 ${i + 1} 话` : map.size > 1 ? `第 ${i + 1} 话` : '全一话', files }))
  return buildComic(title, '佚名', format, groups, comicCover(title, '本地漫画', 'sea'))
}

async function importImageGroup(files: File[], title: string): Promise<Book> {
  const withPaths = files.map((f) => ({ file: f, rel: (f as any).webkitRelativePath || '' }))
  const chapterMap = new Map<string, { path: string; blob: Blob }[]>()
  for (const { file, rel } of withPaths) {
    const parts = rel.split('/').filter(Boolean)
    const sub = parts.length > 1 ? parts.slice(1, -1).join('/') : ''
    if (!chapterMap.has(sub)) chapterMap.set(sub, [])
    chapterMap.get(sub)!.push({ path: rel || file.name, blob: file })
  }
  const groups = Array.from(chapterMap.entries())
    .sort((a, b) => naturalSort(a[0], b[0]))
    .map(([d, list], i) => ({ name: d ? baseName(d) || `第 ${i + 1} 话` : chapterMap.size > 1 ? `第 ${i + 1} 话` : '全一话', files: list }))
  return buildComic(title || '图片漫画', '本地图片', '图片', groups, comicCover(title || '图片漫画', '本地图片', 'rain'))
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

async function importPdf(file: File): Promise<Book> {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pages: string[] = []
  const maxPages = Math.min(doc.numPages, 200)
  for (let i = 1; i <= maxPages; i++) {
    const page = await doc.getPage(i)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(2, 1200 / base.width)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const ctx = canvas.getContext('2d')!
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
    pages.push(canvas.toDataURL('image/jpeg', 0.84))
    page.cleanup()
  }
  const title = baseName(file.name) || '未命名 PDF'
  const [p, m] = COVER_PALETTES[hash(title) % COVER_PALETTES.length]
  return {
    id: uid(),
    title,
    author: 'PDF 文档',
    type: 'comic',
    format: 'PDF',
    cover: pages[0] || novelCover(title, 'PDF', p as any, m),
    groupId: null,
    description: `PDF 文档 · 共 ${doc.numPages} 页${doc.numPages > maxPages ? `（已导入前 ${maxPages} 页）` : ''}`,
    chapters: [{ title: `全 ${maxPages} 页`, pages }],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

/* ------------------------------------------------------------------ */
/* entry                                                               */
/* ------------------------------------------------------------------ */

export const NOVEL_EXT = ['.epub', '.txt', '.mobi', '.azw', '.azw3', '.fb2', '.html', '.htm', '.xhtml', '.md', '.markdown', '.docx']
export const COMIC_EXT = ['.pdf', '.cbz', '.cbr', '.cb7', '.cbt', '.zip', '.rar', '.7z']
export const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif']
export const SUPPORTED_EXT = [...NOVEL_EXT, ...COMIC_EXT, ...IMAGE_EXT]

export function isImageName(name: string) {
  return IMAGE_EXT.some((e) => name.toLowerCase().endsWith(e))
}

export async function importLocalFile(file: File): Promise<Book> {
  const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase()
  if (ext === '.txt') return importTxt(file)
  if (ext === '.epub') return importEpub(file)
  if (isExtraNovel(file.name)) return importNovelExtra(file)
  if (ext === '.pdf') return importPdf(file)
  if (ext === '.cbz' || ext === '.zip') return importZipComic(file, ext === '.zip' ? 'ZIP' : 'CBZ')
  if (ext === '.cbr') return importArchiveComic(file, 'CBR')
  if (ext === '.rar') return importArchiveComic(file, 'RAR')
  if (ext === '.cb7') return importArchiveComic(file, 'CB7')
  if (ext === '.cbt') return importArchiveComic(file, 'CBT')
  if (ext === '.7z') return importArchiveComic(file, '7Z')
  if (isImageName(file.name)) return importImageGroup([file], baseName(file.name))
  throw new Error(`暂不支持 ${ext || '该'} 格式`)
}

/** 支持一次导入多个文件/文件夹，自动把散图按文件夹合成为漫画 */
export async function importLocalFiles(files: File[]): Promise<Book[]> {
  const books: Book[] = []
  const images: File[] = []
  for (const f of files) {
    if (isImageName(f.name)) {
      images.push(f)
      continue
    }
    if (!SUPPORTED_EXT.some((e) => f.name.toLowerCase().endsWith(e))) continue
    try {
      books.push(await importLocalFile(f))
    } catch (e) {
      console.warn('导入失败', f.name, e)
    }
  }
  if (images.length) {
    const groups = new Map<string, File[]>()
    for (const f of images) {
      const rel = (f as any).webkitRelativePath || ''
      const key = rel.includes('/') ? rel.split('/')[0] : '__single__'
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(f)
    }
    for (const [key, list] of groups) {
      const title = key === '__single__' ? (list.length === 1 ? baseName(list[0].name) : `图片漫画 · ${list.length} 页`) : baseName(key)
      try {
        books.push(await importImageGroup(list, title))
      } catch (e) {
        console.warn('图片导入失败', key, e)
      }
    }
  }
  return books
}
