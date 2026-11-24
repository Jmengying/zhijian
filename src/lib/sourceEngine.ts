import type { Book, BookSource, Chapter, SearchResult } from '../types'
import { novelCover } from './art'

/* ------------------------------------------------------------------ */
/* fetch + encoding                                                    */
/* ------------------------------------------------------------------ */

function proxied(url: string, proxy: string) {
  if (!proxy || !/^https?:/i.test(url)) return url
  if (proxy.includes('{url}')) return proxy.replace('{url}', encodeURIComponent(url))
  return proxy + url
}

function builtinProxy(url: string, opts: { method?: string; body?: string } = {}) {
  const params = new URLSearchParams({ url })
  if (opts.method && opts.method.toUpperCase() !== 'GET') params.set('method', opts.method.toUpperCase())
  if (opts.body) params.set('body', opts.body)
  return `/__fetch?${params.toString()}`
}

function javaShim() {
  return {
    encodeURI: (s: string) => encodeURI(String(s)),
    encodeURIComponent: (s: string) => encodeURIComponent(String(s)),
    base64Encode: (s: string) => btoa(unescape(encodeURIComponent(String(s)))),
    base64Decode: (s: string) => decodeURIComponent(escape(atob(String(s)))),
    hexDecodeToString: (s: string) => {
      const hex = String(s).replace(/\s/g, '')
      const bytes = new Uint8Array(hex.length / 2)
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
      return new TextDecoder('utf-8').decode(bytes)
    },
    getString: (path: string) => {
      const obj = (globalThis as any).__zjCtx
      if (!path?.startsWith('$')) return ''
      try {
        return jsonPath(obj, path)
      } catch {
        return ''
      }
    },
  }
}

/** 解析 Legado 附带在 URL 后的请求选项：url,{"method":"POST","body":"..."} */
export function parseUrlOptions(raw: string): { url: string; method: string; body?: string; charset?: string; headers?: Record<string, string>; webView?: boolean } {
  let url = raw.trim()
  let opts: any = {}
  const i = url.lastIndexOf(',{')
  if (i > 0 && url.endsWith('}')) {
    try {
      opts = JSON.parse(url.slice(i + 1))
      url = url.slice(0, i)
    } catch {
      /* keep */
    }
  }
  return {
    url,
    method: String(opts.method || 'GET').toUpperCase(),
    body: opts.body ? String(opts.body) : undefined,
    charset: opts.charset ? String(opts.charset) : undefined,
    headers: opts.headers && typeof opts.headers === 'object' ? opts.headers : undefined,
    webView: !!opts.webView,
  }
}

export function detectEncoding(buf: ArrayBuffer, contentType = ''): string {
  const head = new Uint8Array(buf.slice(0, 2048))
  if (head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf) return 'utf-8'
  if (head[0] === 0xff && head[1] === 0xfe) return 'utf-16le'
  if (head[0] === 0xfe && head[1] === 0xff) return 'utf-16be'
  const ascii = new TextDecoder('latin1').decode(head).toLowerCase()
  const ct = contentType.toLowerCase()
  const m =
    ct.match(/charset=["']?([\w-]+)/) ||
    ascii.match(/charset=["']?([\w-]+)/) ||
    ascii.match(/<meta[^>]+encoding=["']?([\w-]+)/)
  if (m) {
    const enc = m[1].toLowerCase()
    if (enc === 'gb2312' || enc === 'gbk' || enc === 'gb18030') return 'gb18030'
    return enc
  }
  return 'utf-8'
}

function isNativeApp(): boolean {
  const cap = (globalThis as any).Capacitor
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform())
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const clean = String(b64).replace(/[\r\n\s]/g, '')
  const bin = atob(clean)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function headerValue(headers: Record<string, string> | undefined, name: string): string {
  if (!headers) return ''
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase())
  return key ? String(headers[key]) : ''
}

/** 原生端（Android / iOS）通过 CapacitorHttp 直接发请求，绕过 WebView 的 CORS 限制 */
async function nativeFetch(
  url: string,
  method: string,
  body: string | undefined,
  headers: Record<string, string>,
): Promise<{ buf: ArrayBuffer; contentType: string; status: number }> {
  const { CapacitorHttp } = await import('@capacitor/core')
  const res: any = await CapacitorHttp.request({
    url,
    method,
    headers,
    data: body,
    responseType: 'arraybuffer',
    connectTimeout: 15000,
    readTimeout: 20000,
  })
  const status = Number(res?.status || 0)
  const contentType = headerValue(res?.headers, 'content-type')
  const buf =
    typeof res?.data === 'string'
      ? base64ToArrayBuffer(res.data)
      : new TextEncoder().encode(String(res?.data ?? '')).buffer
  if (status && (status < 200 || status >= 300)) throw new Error(`HTTP ${status}`)
  return { buf, contentType, status }
}

export async function fetchText(
  url: string,
  proxy = '',
  opts: { method?: string; body?: string; charset?: string; headers?: Record<string, string> } = {},
): Promise<string> {
  const method = (opts.method || 'GET').toUpperCase()
  const headers: Record<string, string> = {
    Accept: 'text/html,application/json,*/*',
    ...(opts.headers || {}),
  }

  let buf: ArrayBuffer = new ArrayBuffer(0)
  let contentType = ''

  if (isNativeApp() && /^https?:/i.test(url)) {
    const r = await nativeFetch(url, method, opts.body, headers)
    buf = r.buf
    contentType = r.contentType
  } else {
    const isLocalProxy = !proxy || proxy.startsWith('/__fetch')
    const useBuiltin = /^https?:/i.test(url) && (isLocalProxy ? Boolean(proxy) || import.meta.env.DEV : false)
    const target = useBuiltin ? builtinProxy(url, { method, body: opts.body }) : proxied(url, proxy)
    const res = await fetch(target, {
      method: useBuiltin || (proxy && proxy !== '/__fetch?url=') ? 'GET' : method,
      body: (useBuiltin || (proxy && proxy !== '/__fetch?url=') ? undefined : opts.body) as any,
      headers,
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    buf = await res.arrayBuffer()
    contentType = res.headers.get('content-type') || ''
  }

  const enc = opts.charset
    ? /(gbk|gb2312|gb18030)/i.test(opts.charset)
      ? 'gb18030'
      : opts.charset
    : detectEncoding(buf, contentType)
  try {
    return new TextDecoder(enc, { fatal: false }).decode(buf)
  } catch {
    return new TextDecoder('utf-8').decode(buf)
  }
}

export function resolveUrl(base: string, rel: string) {
  if (!rel) return base
  if (/^(https?:|data:|blob:)/i.test(rel)) return rel
  try {
    return new URL(rel, base || location.href).href
  } catch {
    return rel
  }
}

/* ------------------------------------------------------------------ */
/* JSONPath mini                                                       */
/* ------------------------------------------------------------------ */

function jsonPath(input: any, path: string): any {
  let p = path.trim()
  if (p.startsWith('$')) p = p.slice(1)
  if (!p) return input
  const tokens: (string | number | '*')[] = []
  const re = /\.([^.[\]]+)|\[(\*|\d+|'[^']*'|"[^"]*")\]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(p))) {
    if (m[1] !== undefined) tokens.push(m[1])
    else {
      const raw = m[2]
      if (raw === '*') tokens.push('*')
      else if (/^\d+$/.test(raw)) tokens.push(Number(raw))
      else tokens.push(raw.slice(1, -1))
    }
  }
  let cur: any = input
  for (const t of tokens) {
    if (t === '*') {
      if (Array.isArray(cur)) cur = cur
      else if (cur && typeof cur === 'object') cur = Object.values(cur)
      else return []
    } else if (Array.isArray(cur)) {
      cur = cur.map((v) => (v == null ? undefined : v[t])).filter((v) => v !== undefined)
    } else if (cur && typeof cur === 'object') {
      cur = cur[t]
    } else return undefined
  }
  return cur
}

/* ------------------------------------------------------------------ */
/* rule evaluation                                                     */
/* ------------------------------------------------------------------ */

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc
    .querySelectorAll(
      'script,style,noscript,iframe,svg,nav,header,footer,aside,button,select,input,textarea,form,[role="toolbar"],[class*="toolbar"],[class*="tool-bar"],[class*="reader-menu"],[class*="settings"],[class*="fontsize"],[class*="font-size"],[class*="theme-panel"],[class*="recommend"],[class*="related"]',
    )
    .forEach((n) => n.remove())
  // 很多书源正文只用 <br> 分行，必须在读取 textContent 前转换
  doc.querySelectorAll('br').forEach((br) => br.replaceWith(doc.createTextNode('\n')))
  doc.querySelectorAll('p,div,section,article,li,h1,h2,h3,h4,blockquote,pre,tr,td,figure,figcaption').forEach((el) => {
    el.appendChild(doc.createTextNode('\n\n'))
  })
  let text = doc.body.textContent || ''
  text = text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text
}

function nodeString(node: any): string {
  if (node == null) return ''
  if (typeof node === 'string') return node
  if (typeof node === 'number' || typeof node === 'boolean') return String(node)
  if (node.nodeType === 1) return (node.textContent || '').trim()
  if (node.nodeType === 2) return String(node.nodeValue || '')
  if (node.nodeType === 3 || node.nodeType === 4) return String(node.textContent || '')
  if (Array.isArray(node)) return node.map(nodeString).filter(Boolean).join('\n')
  if (typeof node === 'object') {
    if ('text' in node) return String(node.text)
    if ('content' in node) return String(node.content)
    return JSON.stringify(node)
  }
  return String(node)
}

function runJs(code: string, resultValue: any, ctx: any, doc: Document, baseUrl: string): any {
  try {
    ;(globalThis as any).__zjCtx = ctx
    const java = javaShim()
    const source: any = { getKey: () => baseUrl, getVariable: () => '', setVariable: () => undefined }
    const exprOnly = !/\b(return|var|let|const|if|else|for|while|function|switch|try|throw)\b/.test(code) && !code.includes(';')
    const body = exprOnly ? `return (${code});` : `${code}\n;return typeof result !== 'undefined' ? result : undefined;`
    const fn = new Function('ctx', 'doc', 'baseUrl', 'text', 'result', 'java', 'source', 'key', 'page', `"use strict";${body}`)
    const text = nodeString(resultValue)
    return fn(ctx, doc, baseUrl, text, text, java, source, (globalThis as any).__zjKey || '', (globalThis as any).__zjPage || 1)
  } catch (e) {
    console.warn('JS 规则执行失败', e)
    return ''
  }
}

const ATTR_SUFFIX = /^(text|textContent|textNodes|ownText|html|innerHTML|href|src|title|alt|value|content|data-[\w-]+)$/i

function splitRuleAtoms(rule: string): string[] {
  const parts: string[] = []
  let buf = ''
  let depth = 0
  for (const ch of rule) {
    if (ch === '[' || ch === '(') depth++
    if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1)
    if (ch === '@' && depth === 0) {
      parts.push(buf)
      buf = ''
    } else buf += ch
  }
  parts.push(buf)
  return parts.map((x) => x.trim()).filter((x, i) => x !== '' || i === 0)
}

function legadoToken(seg: string): { selector: string; pick?: number; drop: number[]; contains: string[]; notContains: string[]; eq?: number } {
  let s = seg.trim()
  let pick: number | undefined
  const drop: number[] = []
  let eq: number | undefined
  const contains: string[] = []
  const notContains: string[] = []

  // class.xxx.yyy / id.xxx / tag.xxx
  if (s.startsWith('class.')) {
    const names = s.slice(6).split(/\s+/).filter(Boolean)
    s = names.map((n) => (n.startsWith('.') ? n : '.' + n)).join('')
  } else if (s.startsWith('id.')) {
    s = '#' + s.slice(3).split(/\s+/)[0]
  } else if (s.startsWith('tag.')) {
    s = s.slice(4)
  }

  // contains / not(:contains)
  s = s.replace(/:not\(:contains\((['"]?)(.*?)\1\)\)/gi, (_m, _q, t) => {
    notContains.push(String(t))
    return ''
  })
  s = s.replace(/:contains\((['"]?)(.*?)\1\)/gi, (_m, _q, t) => {
    contains.push(String(t))
    return ''
  })
  const eqm = s.match(/:eq\((-?\d+)\)/)
  if (eqm) {
    eq = Number(eqm[1])
    s = s.replace(eqm[0], '')
  }

  // !0:1:2 形式，表示排除这些索引
  const bang = s.match(/^(.*?)!(-?\d+(?::-?\d+)*)$/)
  if (bang) {
    s = bang[1]
    bang[2].split(':').forEach((n) => drop.push(Number(n)))
  }

  // p.1 / .class.1 / li.-1 索引
  const idx = s.match(/^(.*?)\.(-?\d+)$/)
  if (idx && idx[1] && !idx[1].endsWith('.')) {
    s = idx[1]
    pick = Number(idx[2])
  }
  // [0] 索引
  const br = s.match(/^(.*?)\[(-?\d+)\]$/)
  if (br) {
    s = br[1]
    pick = Number(br[2])
  }
  return { selector: s, pick, drop, contains, notContains, eq }
}

function applyIndexes(nodes: Element[], info: ReturnType<typeof legadoToken>) {
  let list = nodes
  if (info.drop.length) list = list.filter((_, i) => !info.drop.includes(i))
  if (info.contains.length) list = list.filter((n) => info.contains.every((t) => (n.textContent || '').includes(t)))
  if (info.notContains.length) list = list.filter((n) => info.notContains.every((t) => !(n.textContent || '').includes(t)))
  if (info.eq !== undefined) {
    const i = info.eq < 0 ? list.length + info.eq : info.eq
    list = list[i] ? [list[i]] : []
  }
  if (info.pick !== undefined) {
    const i = info.pick < 0 ? list.length + info.pick : info.pick
    list = list[i] ? [list[i]] : []
  }
  return list
}

function evalCssChain(rule: string, ctx: any, doc: Document): any {
  if (!rule) return undefined
  if (rule.startsWith('$') || rule.startsWith('/') || rule.startsWith('.//') || rule.startsWith('<js>') || /@js:/i.test(rule)) return undefined
  if (/^##/.test(rule)) return undefined

  let raw = rule.trim()
  let reverse = false
  if (raw.startsWith('-')) {
    reverse = true
    raw = raw.slice(1).trim()
  }
  const atoms = splitRuleAtoms(raw)
  if (!atoms.length) return undefined
  let suffix = ''
  if (atoms.length > 1 && ATTR_SUFFIX.test(atoms[atoms.length - 1])) {
    suffix = atoms.pop()!
  } else if (atoms.length === 1 && ATTR_SUFFIX.test(atoms[0])) {
    suffix = atoms.pop()!
  }
  const steps = atoms.map(legadoToken).filter((x) => x.selector)
  if (!steps.length && !suffix) return undefined

  let current: Element[] = []
  if (!steps.length) {
    current = ctx && ctx.nodeType === 1 ? [ctx] : []
  } else {
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]
      let found: Element[] = []
      try {
        if (step.selector.startsWith('text.')) {
          const phrase = step.selector.slice(5).trim()
          const scope = i === 0 ? (ctx && ctx.nodeType === 1 ? (ctx as Element) : doc) : (current[0] || doc)
          found = Array.from((scope as ParentNode).querySelectorAll('a,span,button,li,p,dd,div')).filter((el) => {
            const t = (el.textContent || '').replace(/\s+/g, '')
            return t === phrase || t.includes(phrase)
          })
          if (found.length > 1) found = [found[0]]
        } else if (i === 0) {
          if (ctx && ctx.nodeType === 1) {
            found = Array.from((ctx as Element).querySelectorAll(step.selector))
            if (!found.length) {
              try {
                if ((ctx as Element).matches(step.selector)) found = [ctx as Element]
              } catch {
                /* ignore */
              }
            }
          } else found = Array.from(doc.querySelectorAll(step.selector))
        } else {
          for (const node of current) found.push(...Array.from(node.querySelectorAll(step.selector)))
        }
      } catch {
        return ''
      }
      current = applyIndexes(found, step)
    }
  }
  if (reverse) current = [...current].reverse()
  if (!suffix) {
    if (current.length === 1) return current[0]
    return current
  }
  const mapped = current.map((n) => {
    if (suffix === 'text' || suffix === 'textContent' || suffix === 'textNodes' || suffix === 'ownText')
      return (n.textContent || '').trim()
    if (suffix === 'html' || suffix === 'innerHTML') return n.innerHTML || ''
    return n.getAttribute(suffix) || ''
  })
  if (suffix === 'textNodes') {
    return mapped.flatMap((x) => String(x).split(/\s*\n\s*/).filter(Boolean))
  }
  const flat = mapped.filter((x) => String(x).trim())
  if (reverse) flat.reverse()
  return flat.length === 1 ? flat[0] : flat
}

export function evalRule(rule: string | undefined, ctx: any, doc: Document, baseUrl: string): any {
  if (!rule) return ''
  const trimmed = rule.trim()
  if (trimmed.includes('||')) {
    for (const alt of trimmed.split('||')) {
      const r = evalRule(alt.trim(), ctx, doc, baseUrl)
      if (nodeString(r).trim()) return r
    }
    return ''
  }
  if (trimmed.includes('&&')) {
    const results = trimmed.split('&&').map((r) => evalRule(r.trim(), ctx, doc, baseUrl))
    const arr = results.flatMap((r) => (Array.isArray(r) ? r : [r])).filter((r) => nodeString(r).trim())
    return arr.length === 1 ? arr[0] : arr
  }

  // 规则管道：selector@js:code 或 $.path@js:code
  const jsPipe = trimmed.match(/^([\s\S]+?)@js:([\s\S]*)$/i)
  if (jsPipe && !trimmed.toLowerCase().startsWith('@js:')) {
    const base = evalRule(jsPipe[1], ctx, doc, baseUrl)
    return runJs(jsPipe[2], base, ctx, doc, baseUrl)
  }

  // JS
  const js = trimmed.match(/^<js>([\s\S]*)<\/js>$/i) || trimmed.match(/^@js:([\s\S]*)$/i)
  if (js) return runJs(js[1], ctx, ctx, doc, baseUrl)

  // regex
  const reg = trimmed.match(/^##([\s\S]+?)##(.*)$/) || trimmed.match(/^regex:([\s\S]+?)##(.*)$/)
  if (reg) {
    try {
      const src = ctx && ctx.nodeType === 1 ? (ctx as Element).outerHTML : nodeString(ctx)
      return src.replace(new RegExp(reg[1], 'gs'), reg[2].replace(/\$(\d)/g, '$$$1'))
    } catch {
      return ''
    }
  }

  // JSONPath
  if (trimmed.startsWith('$')) {
    return jsonPath(ctx, trimmed)
  }

  // XPath
  if (trimmed.startsWith('/') || trimmed.startsWith('.//') || trimmed.startsWith('@XPath:')) {
    const expr = trimmed.replace(/^@XPath:/i, '')
    try {
      const res = doc.evaluate(expr, ctx && ctx.nodeType === 1 ? ctx : doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
      const nodes: Node[] = []
      for (let i = 0; i < res.snapshotLength; i++) nodes.push(res.snapshotItem(i)!)
      if (!nodes.length) {
        const str = doc.evaluate(expr, ctx && ctx.nodeType === 1 ? ctx : doc, null, XPathResult.STRING_TYPE, null).stringValue
        return str
      }
      return nodes.length === 1 ? nodes[0] : nodes
    } catch (e) {
      return ''
    }
  }

  // CSS / Legado 选择器链
  const chain = evalCssChain(trimmed, ctx, doc)
  if (chain !== undefined) return chain
  return ''

}

function listOf(value: any): any[] {
  if (value == null) return []
  if (Array.isArray(value)) return value
  return [value]
}

function field(rule: string | undefined, item: any, doc: Document, base: string) {
  try {
    const v = evalRule(rule, item, doc, base)
    return nodeString(v).replace(/\s+/g, ' ').trim()
  } catch {
    return ''
  }
}

/* ------------------------------------------------------------------ */
/* Search / info / toc / content                                       */
/* ------------------------------------------------------------------ */

function buildSearchUrl(source: BookSource, key: string, page: number) {
  let raw = source.ruleSearch.searchUrl || source.searchUrl || ''
  if (!raw) return null
  ;(globalThis as any).__zjKey = key
  ;(globalThis as any).__zjPage = page
  if (/^(<js>|@js:)/i.test(raw.trim())) {
    const doc = document.implementation.createHTMLDocument('')
    const code = raw.trim().replace(/^<js>/i, '').replace(/<\/js>$/i, '').replace(/^@js:/i, '')
    raw = nodeString(runJs(code, '', null, doc, source.bookSourceUrl))
  }
  const enc = encodeURIComponent(key)
  raw = raw.replace(/\{\{key\}\}/g, enc).replace(/\{\{page\}\}/g, String(page)).replace(/%s/g, enc)
  const opts = parseUrlOptions(raw)
  return {
    ...opts,
    url: resolveUrl(source.bookSourceUrl, opts.url),
    body: opts.body?.replace(/\{\{key\}\}/g, enc).replace(/\{\{page\}\}/g, String(page)),
  }
}

function sourceHeaders(source: BookSource) {
  if (!source.header) return {}
  try {
    const h = JSON.parse(source.header)
    return typeof h === 'object' && h ? h : {}
  } catch {
    return {}
  }
}

export async function searchSource(source: BookSource, key: string, proxy = ''): Promise<SearchResult[]> {
  if (!source.enabled) return []
  const built = buildSearchUrl(source, key, 1)
  if (!built) return []
  if ((built as any).webView) throw new Error('该源需要 WebView，当前网页模式不支持')
  const url = built.url
  const raw = await fetchText(url, proxy, {
    method: built.method,
    body: built.body,
    charset: built.charset,
    headers: { ...sourceHeaders(source), ...(built.headers || {}) },
  })
  let doc = new DOMParser().parseFromString(raw, 'text/html')
  let ctx: any = doc.body
  let data: any = null
  try {
    data = JSON.parse(raw)
    ctx = data
    doc = new DOMParser().parseFromString('', 'text/html')
  } catch {
    /* html */
  }
  const list = listOf(evalRule(source.ruleSearch.bookList, ctx, doc, url))
  const out: SearchResult[] = []
  for (const item of list.slice(0, 30)) {
    const name = field(source.ruleSearch.name, item, doc, url)
    if (!name) continue
    const bookUrl = field(source.ruleSearch.bookUrl, item, doc, url)
    const cover = field(source.ruleSearch.coverUrl, item, doc, url)
    out.push({
      sourceId: source.id,
      sourceName: source.bookSourceName,
      name,
      author: field(source.ruleSearch.author, item, doc, url) || '佚名',
      coverUrl: cover ? resolveUrl(url, cover) : undefined,
      intro: field(source.ruleSearch.intro, item, doc, url),
      kind: field(source.ruleSearch.kind, item, doc, url),
      lastChapter: field(source.ruleSearch.lastChapter, item, doc, url),
      wordCount: field(source.ruleSearch.wordCount, item, doc, url),
      bookUrl: bookUrl ? resolveUrl(url, bookUrl) : '',
    })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 正文噪声清理：书源页面常把阅读器的设置面板一起塞进正文容器           */
/* ------------------------------------------------------------------ */

// 强噪声：整行就是一个明确的 UI 控件文字，正文里不会单独成行
const STRONG_LINE_RE =
  /^(热门推荐|相关推荐|猜你喜欢|为你推荐|推荐阅读|最新章节|全部章节|加载中|加载更多|正在加载|正在努力加载|word模式|上班族必备|宽度|默认|字号|字体|字体大小|字体颜色|字体粗细|行距|行间距|段距|段间距|字间距|页边距|边距|背景|背景颜色|背景色|背景图片|翻页|翻页方式|翻页动画|阅读模式|阅读设置|护眼|护眼模式|关灯|开灯|夜间|夜间模式|日间|日间模式|白天|亮度|全屏|退出|返回|目录|设置|主题|换源|缓存|离线|听书|朗读|语速|音调|定时|睡眠|自动翻页|自动阅读|自动购买|自动订阅|上一章|下一章|上一页|下一页|加入书签|章节报错|举报|投推荐票|求收藏|求推荐|求月票|打赏|手机版|电脑版|客户端|下载APP|扫码|返回目录|返回书页|返回列表|返回顶部|点击继续阅读|阅读记录|章节内容|本章完|本章未完|正文卷|作品相关)[：:…\.、!！]*$/i

// 弱噪声：单独出现可能是正文里的一个词，但在设置面板里通常成组出现
const WEAK_LINE_RE =
  /^(白雪|雪白|明黄|鹅黄|淡黄|浅黄|土黄|米黄|杏黄|淡绿|浅绿|嫩绿|草绿|墨绿|深绿|青绿|橄榄绿|淡蓝|浅蓝|天蓝|深蓝|墨蓝|灰蓝|青蓝|靛蓝|淡紫|浅紫|深紫|紫色|粉红|淡粉|浅粉|玫瑰红|桃红|橙色|橘色|浅橙|褐色|棕色|咖啡色|灰色|浅灰|深灰|墨灰|茶色|米色|米白|羊皮纸|牛皮纸|纸白|豆沙|橄榄|白色|黑色|红色|绿色|蓝色|粉色|护眼绿|青草绿|牛皮纸黄|宋体|黑体|楷体|仿宋|雅黑|微软雅黑|苹方|思源宋体|思源黑体|方正书宋|方正兰亭|系统默认|默认字体|左右翻页|上下翻页|无动画|滑动翻页|覆盖翻页|仿真翻页|点击翻页|音量键翻页|向右翻页|向左翻页)$/

type LineLevel = 0 | 1 | 2

function lineLevel(line: string): LineLevel {
  const c = line.replace(/\s+/g, '')
  if (!c) return 2
  if (STRONG_LINE_RE.test(c)) return 2
  // 14px / 1.5em / 20pt / 12 这种纯数值选项
  if (/^\d{1,3}(\.\d+)?(px|pt|em|rem)$/i.test(c)) return 2
  if (/^(\d{1,3}(\.\d+)?(px|pt|em|rem))+$/i.test(c)) return 2
  if (/^\d{1,3}%$/.test(c)) return 2
  if ((c.match(/\d{1,3}(px|pt)/gi) || []).length >= 3) return 2
  if (/^(上一章|下一章|目录|返回书目|加入书签|章节报错|上一页|下一页)(上一章|下一章|目录|返回书目|加入书签|章节报错|上一页|下一页)+$/.test(c)) return 2
  if (/^[\-—_=*·•~]{3,}$/.test(c)) return 2
  // 三个以上颜色词连成一行
  if ((c.match(/(白雪|明黄|淡绿|浅绿|深灰|茶色|护眼|红粉|羊皮纸|牛皮纸)/g) || []).length >= 3) return 2
  if (WEAK_LINE_RE.test(c)) return 1
  // 字号 / 行距数值
  if (/^\d{1,2}(\.\d)?$/.test(c)) return 1
  return 0
}

export function cleanChapterText(text: string, chapterTitle?: string): string {
  let lines = text
    .split(/\n+/)
    .map((line) => line.replace(/\u00a0/g, ' ').trim())
    .filter(Boolean)

  // 去掉正文开头重复的章节标题（可能带页码标记）
  if (chapterTitle) {
    const target = chapterTitle.replace(/\s+/g, '')
    while (lines.length) {
      const first = lines[0]
        .replace(/第?\s*[\(（]?\s*\d+\s*\/\s*\d+\s*[\)）]?\s*页/g, '')
        .replace(/\s+/g, '')
      if (first && first === target) lines.shift()
      else break
    }
  }

  const levels = lines.map(lineLevel)
  const dropped: boolean[] = lines.map((line, i) => {
    const lv = levels[i]
    if (lv === 2) return true
    if (lv === 0) {
      // 正文行里如果混着一整串字号 / 颜色选项，也整行丢弃
      const c = line.replace(/\s+/g, '')
      return /^(\d{1,3}(px|pt)){4,}/i.test(c)
    }
    // 弱噪声：附近有强噪声行，或自身成组（>=3 行连续）
    const near = levels.slice(Math.max(0, i - 6), i + 7).some((x) => x === 2)
    if (near) return true
    let a = i
    let b = i
    while (a > 0 && levels[a - 1] === 1) a--
    while (b < levels.length - 1 && levels[b + 1] === 1) b++
    return b - a + 1 >= 3
  })

  const kept: string[] = []
  for (let i = 0; i < lines.length; i++) {
    if (dropped[i]) continue
    const line = lines[i]
    const compact = line.replace(/\s+/g, '')
    if (chapterTitle) {
      const stripped = compact
        .replace(/第?\s*[\(（]?\s*\d+\s*\/\s*\d+\s*[\)）]?\s*页/g, '')
        .replace(/\s+/g, '')
      if (stripped === chapterTitle.replace(/\s+/g, '')) continue
    }
    kept.push(line)
  }

  return kept.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
}

function fallbackChapterText(doc: Document): string {
  const selectors = [
    '#chaptercontent',
    '#chapter-content',
    '#content',
    '#booktext',
    '#htmlContent',
    '.ReadAjax_content',
    '.chapter-content',
    '.read-content',
    '.chaptercontent',
    '.content',
    '.showtxt',
    '.yd_text2',
    '.novel-content',
    '.entry-content',
    '.article-content',
    'article',
    'main',
  ]
  let best: Element | null = null
  let bestScore = 0
  const consider = (el: Element) => {
    let text = ''
    try {
      text = htmlToText(el.outerHTML)
    } catch {
      text = el.textContent || ''
    }
    text = text.replace(/\s+/g, ' ').trim()
    if (text.length < 120) return
    const pCount = el.querySelectorAll('p').length
    const links = Array.from(el.querySelectorAll('a')).reduce((n, a) => n + (a.textContent || '').length, 0)
    const score = text.length + pCount * 40 - links * 3
    if (score > bestScore) {
      bestScore = score
      best = el
    }
  }
  for (const sel of selectors) {
    try {
      doc.querySelectorAll(sel).forEach(consider)
    } catch {
      /* ignore */
    }
  }
  if (!best) {
    try {
      doc.querySelectorAll('div,section,article').forEach((el) => {
        if (el.querySelectorAll('p').length >= 3 && (el.textContent || '').length < 60000) consider(el)
      })
    } catch {
      /* ignore */
    }
  }
  if (!best) return ''
  let text = htmlToText((best as Element).outerHTML)
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !/^(请记住|最新网址|本站|一秒记住|手机阅读|加入书签|上一章|下一章|返回目录|章节报错|投推荐票|下载APP|天才一秒)/.test(line) &&
        !/^(笔趣阁|顶点小说|无错书吧|全文阅读|最新章节)/.test(line),
    )
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function fetchToc(source: BookSource, result: SearchResult, proxy = ''): Promise<Book> {
  const bookUrl = result.bookUrl || source.bookSourceUrl
  let doc: Document
  let root: any
  let raw = ''
  try {
    raw = await fetchText(bookUrl, proxy, { headers: sourceHeaders(source) })
    doc = new DOMParser().parseFromString(raw, 'text/html')
    root = doc.body
    try {
      root = JSON.parse(raw)
    } catch {
      /* html */
    }
  } catch {
    doc = new DOMParser().parseFromString('', 'text/html')
    root = doc.body
  }

  const chapters: Chapter[] = []
  const seen = new Set<string>()
  let currentDoc = doc
  let currentRoot = root
  let currentUrl = bookUrl
  let firstPage = true
  let desc: string | undefined

  for (let page = 0; page < 20; page++) {
    if (page === 0) {
      desc = field(source.ruleBookInfo?.intro || source.ruleSearch.intro, currentRoot, currentDoc, currentUrl) || result.intro
    }
    const nodes = listOf(evalRule(source.ruleToc.chapterList, currentRoot, currentDoc, currentUrl))
    for (const n of nodes) {
      const title = field(source.ruleToc.chapterName, n, currentDoc, currentUrl)
      const href = field(source.ruleToc.chapterUrl, n, currentDoc, currentUrl)
      const chapterUrl = href ? resolveUrl(currentUrl, href) : currentUrl
      const key = `${title}|${chapterUrl}`
      if (!title || seen.has(key)) continue
      if (/^(查看全部|查看更多|更多章节|上一页|下一页|目录|返回书目|加入书签|开始阅读|最新章节)/.test(title.trim())) continue
      if (/^(javascript:|#)/i.test(chapterUrl)) continue
      seen.add(key)
      chapters.push({ title, url: chapterUrl, loaded: false })
    }
    firstPage = false
    const nextRule = source.ruleToc.nextTocUrl
    if (!nextRule) break
    const next = field(nextRule, currentRoot, currentDoc, currentUrl)
    if (!next) break
    const nextUrl = resolveUrl(currentUrl, next)
    if (!nextUrl || nextUrl === currentUrl || seen.has(`__page|${nextUrl}`)) break
    seen.add(`__page|${nextUrl}`)
    try {
      const nextRaw = await fetchText(nextUrl, proxy, { headers: sourceHeaders(source) })
      currentDoc = new DOMParser().parseFromString(nextRaw, 'text/html')
      currentRoot = currentDoc.body
      currentUrl = nextUrl
    } catch {
      break
    }
  }

  if (!chapters.length) chapters.push({ title: '正文', url: bookUrl, loaded: false })

  // 站点常把最新章节放在前面；按章节序号判断并反转
  const nums = chapters
    .map((c) => c.title.match(/第\s*(\d+)\s*[章节回]/)?.[1])
    .filter(Boolean)
    .map(Number)
  if (nums.length > 2 && nums[0] > nums[nums.length - 1]) chapters.reverse()

  return {
    id: `src-${source.id}-${Math.random().toString(36).slice(2, 9)}`,
    title: result.name,
    author: result.author,
    type: 'novel',
    format: '在线',
    cover: result.coverUrl || novelCover(result.name, result.author || '佚名', 'indigo', 'stars'),
    groupId: null,
    description: (desc || '来自在线书源').replace(/<[^>]+>/g, '').slice(0, 300),
    chapters,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    sourceId: source.id,
    sourceBookUrl: bookUrl,
    tags: result.kind ? result.kind.split(/[,，\s]/).slice(0, 3) : undefined,
  }
}

export async function fetchChapter(source: BookSource, chapter: Chapter, proxy = ''): Promise<string> {
  if (!chapter.url) return ''
  let url = chapter.url
  let all = ''
  for (let i = 0; i < 8; i++) {
    const raw = await fetchText(url, proxy, { headers: sourceHeaders(source) })
    let doc = new DOMParser().parseFromString(raw, 'text/html')
    let root: any = doc.body
    let data: any = null
    try {
      data = JSON.parse(raw)
      root = data
      doc = new DOMParser().parseFromString('', 'text/html')
    } catch {
      /* html */
    }
    const content = evalRule(source.ruleContent.content, root, doc, url)
    let text =
      content && content.nodeType === 1
        ? htmlToText((content as Element).outerHTML)
        : typeof content === 'string'
          ? data
            ? content
            : htmlToText(content)
          : htmlToText(nodeString(content))
    if (!data && text.replace(/\s+/g, '').length < 60) {
      const guessed = fallbackChapterText(doc)
      if (guessed.length > text.replace(/\s+/g, '').length) text = guessed
    }
    // 部分书源把需要删除的广告 / 提示放在 replaceRegex 里
    const rr = source.ruleContent.replaceRegex
    if (rr && typeof rr === 'string') {
      const m = rr.match(/^##([\s\S]+?)##([\s\S]*)$/)
      if (m) {
        try {
          text = text.replace(new RegExp(m[1], 'g'), m[2])
        } catch {
          /* ignore */
        }
      }
    }
    all += (all ? '\n\n' : '') + text
    const nextRule = source.ruleContent.nextContentUrl
    if (!nextRule) break
    const next = field(nextRule, root, doc, url)
    if (!next) break
    const nextUrl = resolveUrl(url, next)
    if (nextUrl === url) break
    url = nextUrl
  }
  let text = all.trim()
  text = text
    .replace(/（本章未完[^）]*）/g, '')
    .replace(/第?\s*[\(（]\s*\d+\s*\/\s*\d+\s*[\)）]\s*页/g, '')
    .replace(/\(第\s*\d+\s*\/\s*\d+\s*页\)/g, '')
    .replace(/最新网址[：:]\s*\S+/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleanChapterText(text, chapter.title)
}

/* ------------------------------------------------------------------ */
/* import                                                              */
/* ------------------------------------------------------------------ */

export function normalizeSources(input: any): BookSource[] {
  const arr: any[] = Array.isArray(input) ? input : input?.sources || input?.bookSources || [input]
  const out: BookSource[] = []
  for (const s of arr) {
    if (!s || !(s.bookSourceName || s.name)) continue
    out.push({
      id: s.id || `src-${Math.random().toString(36).slice(2, 10)}`,
      bookSourceName: s.bookSourceName || s.name,
      bookSourceUrl: s.bookSourceUrl || s.url || '',
      bookSourceGroup: s.bookSourceGroup || s.group || '社区导入',
      bookSourceComment: String(s.bookSourceComment || s.comment || '')
        .split(/\n/)
        .filter((line: string) => !/^\s*\/\//.test(line))
        .join(' ')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 120),
      enabled: s.enabled !== false,
      builtin: !!s.builtin,
      ruleSearch: {
        ...(s.ruleSearch || {}),
        searchUrl: s.ruleSearch?.searchUrl || s.searchUrl || '',
        bookList: s.ruleSearch?.bookList || s.bookList || '',
        name: s.ruleSearch?.name || s.name || '',
        author: s.ruleSearch?.author || s.author || '',
        coverUrl: s.ruleSearch?.coverUrl || s.coverUrl || '',
        bookUrl: s.ruleSearch?.bookUrl || s.bookUrl || '',
        intro: s.ruleSearch?.intro || s.intro || '',
        kind: s.ruleSearch?.kind || s.kind || '',
        lastChapter: s.ruleSearch?.lastChapter || s.lastChapter || '',
      },
      searchUrl: s.searchUrl || s.ruleSearch?.searchUrl || '',
      header: s.header,
      ruleToc: s.ruleToc || { chapterList: s.chapterList || '', chapterName: s.chapterName || '', chapterUrl: s.chapterUrl || '' },
      ruleContent: s.ruleContent || { content: s.content || '', nextContentUrl: s.nextContentUrl || '' },
      ruleBookInfo: s.ruleBookInfo,
    })
  }
  return out
}

export function sourceCapabilities(source: BookSource): string[] {
  const rules = [
    source.ruleSearch.bookList,
    source.ruleSearch.name,
    source.ruleSearch.bookUrl,
    source.ruleToc.chapterList,
    source.ruleToc.chapterUrl,
    source.ruleContent.content,
  ].filter(Boolean) as string[]
  const caps: string[] = []
  const add = (c: string) => {
    if (!caps.includes(c)) caps.push(c)
  }
  for (const r of rules) {
    if (/@css:/.test(r) || /^[.#]/.test(r) || /^class\./.test(r) || /^id\./.test(r) || /^tag\./.test(r)) add('CSS')
    if (/@XPath:/.test(r) || /^\.?\//.test(r)) add('XPath')
    if (/^\$/.test(r)) add('JSONPath')
    if (/##/.test(r)) add('正则')
    if (/<js>|@js:/i.test(r)) add('JavaScript')
  }
  if (/json/i.test(source.bookSourceUrl) || rules.some((r) => /^\$/.test(r))) add('JSON API')
  return caps.length ? caps : ['JSON API']
}

