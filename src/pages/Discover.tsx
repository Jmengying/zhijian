import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  Compass,
  Download,
  Globe2,
  Info,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  X,
  FileJson,
  Sparkles,
  Eye,
  BookOpen,
  ChevronRight,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Sheet, Confirm, Toggle, EmptyState, Cover } from '../components/ui'
import type { Book, SearchResult } from '../types'
import { fetchText, fetchToc, normalizeSources, searchSource, sourceCapabilities } from '../lib/sourceEngine'
import { rankResults } from '../lib/searchRank'

interface SourceState {
  id: string
  name: string
  state: 'working' | 'done' | 'error' | 'idle'
  count: number
  error?: string
}

function Highlight({ text, keyword }: { text: string; keyword: string }) {
  const q = keyword.trim()
  if (!q) return <>{text}</>
  const idx = text.toLowerCase().indexOf(q.toLowerCase())
  if (idx < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, idx)}
      <mark className="result-hl">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  )
}

export default function Discover() {
  const sources = useStore((s) => s.sources)
  const app = useStore((s) => s.app)
  const books = useStore((s) => s.books)
  const importSources = useStore((s) => s.importSources)
  const toggleSource = useStore((s) => s.toggleSource)
  const setAllSourcesEnabled = useStore((s) => s.setAllSourcesEnabled)
  const removeSource = useStore((s) => s.removeSource)
  const addBooks = useStore((s) => s.addBooks)
  const toast = useUI((s) => s.toast)
  const openDetail = useUI((s) => s.openDetail)
  const openReader = useUI((s) => s.openReader)

  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState(false)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<SearchResult[]>([])
  const [statuses, setStatuses] = useState<SourceState[]>([])
  const [importOpen, setImportOpen] = useState(false)
  const [preview, setPreview] = useState<SearchResult | null>(null)
  const [previewBook, setPreviewBook] = useState<Book | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [previewExpanded, setPreviewExpanded] = useState(false)
  const [previewAdding, setPreviewAdding] = useState(false)
  const [deleteSource, setDeleteSource] = useState<string | null>(null)
  const [tab, setTab] = useState<'paste' | 'url' | 'file' | 'pack'>('paste')
  const [sourceQuery, setSourceQuery] = useState('')
  const [onlyEnabled, setOnlyEnabled] = useState(false)
  const [visibleSources, setVisibleSources] = useState(40)
  const [pasteText, setPasteText] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const previewCache = useRef<Map<string, Book>>(new Map())
  const previewSeq = useRef(0)

  const enabled = useMemo(() => sources.filter((s) => s.enabled), [sources])
  const rankedResults = useMemo(() => rankResults(results, query), [results, query])
  const shownSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase()
    return sources
      .filter((x) => (onlyEnabled ? x.enabled : true))
      .filter((x) => (!q ? true : `${x.bookSourceName}${x.bookSourceUrl}${x.bookSourceGroup || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.builtin ? -1 : 0) - (b.builtin ? -1 : 0) || Number(b.enabled) - Number(a.enabled))
  }, [sources, sourceQuery, onlyEnabled])

  const runSearch = async (keyword?: string) => {
    const key = (keyword ?? query).trim()
    if (!enabled.length) {
      toast('请先启用至少一个书源', 'error')
      return
    }
    if (!key && !enabled.some((s) => s.builtin)) return
    if (searching) return
    setQuery(key)
    setSearching(true)
    setSearched(true)
    setResults([])
    const batch = enabled.slice(0, 20)
    if (enabled.length > 20) toast(`已启用 ${enabled.length} 个源，本次检索前 20 个`, 'info')
    const initial = batch.map((s) => ({ id: s.id, name: s.bookSourceName, state: 'working' as const, count: 0 }))
    setStatuses(initial)
    const all: SearchResult[] = []
    await Promise.all(
      batch.map(async (s) => {
        try {
          const found = await searchSource(s, key || '书', app.proxyUrl)
          all.push(...found)
          setResults([...all])
          setStatuses((prev) =>
            prev.map((p) => (p.id === s.id ? { ...p, state: 'done', count: found.length } : p)),
          )
        } catch (e: any) {
          setStatuses((prev) =>
            prev.map((p) =>
              p.id === s.id
                ? { ...p, state: 'error', error: e?.message === 'Failed to fetch' ? '网络或跨域受限' : e?.message || '搜索失败' }
                : p,
            ),
          )
        }
      }),
    )
    setResults([...all])
    setSearching(false)
  }

  const resultKey = (r: SearchResult) => `${r.sourceId}|${r.bookUrl}|${r.name}|${r.author}`
  const previewOnShelf = preview ? books.find((b) => b.title === preview.name && b.author === preview.author) : undefined

  const openPreview = async (r: SearchResult) => {
    const key = resultKey(r)
    const seq = ++previewSeq.current
    setPreview(r)
    setPreviewExpanded(false)
    setPreviewError('')
    setPreviewAdding(false)
    const cached = previewCache.current.get(key)
    if (cached) {
      setPreviewBook(cached)
      setPreviewLoading(false)
      return
    }
    setPreviewBook(null)
    const source = sources.find((x) => x.id === r.sourceId)
    if (!source) {
      setPreviewError('书源不存在或已被移除')
      return
    }
    setPreviewLoading(true)
    try {
      const book = await fetchToc(source, r, app.proxyUrl)
      if (seq !== previewSeq.current) return
      previewCache.current.set(key, book)
      setPreviewBook(book)
    } catch (e: any) {
      if (seq !== previewSeq.current) return
      setPreviewError(e?.message === 'Failed to fetch' ? '网络请求失败，可能是跨域限制或书源失效' : e?.message || '目录获取失败')
    } finally {
      if (seq === previewSeq.current) setPreviewLoading(false)
    }
  }

  const closePreview = () => {
    previewSeq.current++
    setPreview(null)
    setPreviewBook(null)
    setPreviewLoading(false)
    setPreviewError('')
    setPreviewExpanded(false)
  }

  const addPreviewToShelf = async (andRead: boolean) => {
    if (!preview) return
    if (previewOnShelf) {
      closePreview()
      window.setTimeout(() => (andRead ? openReader(previewOnShelf.id, { chapter: 0, percent: 0, page: 0 }) : openDetail(previewOnShelf.id)), 120)
      return
    }
    if (!previewBook) return
    setPreviewAdding(true)
    addBooks([previewBook])
    toast(`已添加《${previewBook.title}》，章节将在阅读时缓存`)
    setPreviewAdding(false)
    if (andRead) {
      const id = previewBook.id
      closePreview()
      window.setTimeout(() => openReader(id, { chapter: 0, percent: 0, page: 0 }), 140)
    }
  }

  const handleResultClick = (r: SearchResult) => {
    const shelf = books.find((b) => b.title === r.name && b.author === r.author)
    if (shelf) {
      openDetail(shelf.id)
      return
    }
    openPreview(r)
  }


  const doImport = async (raw: string, label: string) => {
    try {
      const data = JSON.parse(raw)
      const list = normalizeSources(data)
      if (!list.length) throw new Error('没有识别到有效的书源')
      const n = importSources(list)
      if (n && list.length > 30) toast(`已导入 ${n} 个书源，默认全部停用，请按需开启`, 'success')
      else toast(n ? `已导入 ${n} 个书源` : '这些书源已存在', n ? 'success' : 'info')
      setImportOpen(false)
      setPasteText('')
      setSourceUrl('')
    } catch (e: any) {
      toast(`${label}解析失败：${e?.message || 'JSON 格式有误'}`, 'error')
    }
  }

  const importFromUrl = async () => {
    if (!sourceUrl.trim()) return
    setImporting(true)
    try {
      const text = await fetchText(sourceUrl.trim(), app.proxyUrl)
      await doImport(text, '书源')
    } catch (e: any) {
      toast('拉取书源失败：' + (e?.message || '可能需要 CORS 代理'), 'error')
    }
    setImporting(false)
  }

  const importPack = async () => {
    setImporting(true)
    try {
      const res = await fetch('/sources/community-pack.json')
      const raw = await res.text()
      await doImport(raw, '示例书源包')
    } catch {
      toast('示例书源包加载失败', 'error')
    }
    setImporting(false)
  }

  const totalEnabled = enabled.length
  const errors = statuses.filter((s) => s.state === 'error').length

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>书源</h1>
          <p>{sources.length} 个书源 · {totalEnabled} 个已启用 · 兼容 Legado 格式</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost" onClick={() => setImportOpen(true)}>
            <Download size={15} /> 导入书源
          </button>
        </div>
      </div>

      <div className="discover-search">
        <h2>跨源搜索</h2>
        <p>同时检索所有已启用书源，结果按关键词相关性排序，可先预览详情再决定是否加入书架。</p>
      </div>

      <div className="search-line">
          <Search size={16} className="search-ico" />
          <input
            className="search-input"
            placeholder="输入书名或作者，回车搜索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runSearch()}
          />
          <button className="btn primary" onClick={() => runSearch()} disabled={searching}>
            {searching ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
            {searching ? '搜索中' : '搜索'}
          </button>
        </div>
        {(statuses.length > 0 || searching) && (
          <div className="source-status">
            {statuses.map((s) => {
              const errText = s.state === 'error' ? s.error || '失败' : ''
              const shown =
                s.state === 'working'
                  ? '检索中'
                  : s.state === 'error'
                    ? errText.length > 36
                      ? `${errText.slice(0, 36)}…`
                      : errText
                    : `${s.count} 条`
              return (
                <span className="tag" key={s.id} title={errText || undefined}>
                  {s.state === 'working' ? (
                    <Loader2 size={11} className="spin" />
                  ) : s.state === 'error' ? (
                    <AlertCircle size={11} color="var(--danger)" />
                  ) : (
                    <Check size={11} color="#2E8B6D" />
                  )}
                  <span className="tag-text">
                    {s.name} · {shown}
                  </span>
                </span>
              )
            })}
            {!searching && results.length > 0 && (
              <span className="tag accent">
                <Sparkles size={11} /> 共 {results.length} 条结果
              </span>
            )}
          </div>
        )}
        <div className="discover-note">
          <ShieldCheck size={13} style={{ flex: '0 0 auto', marginTop: 1 }} />
          <span>
            书源规则支持 CSS 选择器、XPath、JSONPath、正则与 JavaScript；自动识别 GBK / GB2312 / GB18030
            编码及 JSON API，多页章节会连续抓取并缓存到本机。网络站点若被 CORS 拦截，可在「我的 → 网络代理」配置代理。
          </span>
        </div>

      {searched && !searching && results.length === 0 && errors > 0 && (
        <EmptyState
          icon={<Wifi size={22} />}
          title="书源暂时没有返回结果"
          text="部分站点存在跨域限制或需要代理。内置示例源可离线体验完整规则链路。"
          action={<button className="btn ghost" onClick={() => runSearch('夜')}>试用示例源</button>}
        />
      )}

      {results.length > 0 && (
        <>
          <div className="result-head">
            <h3>搜索结果</h3>
            <span style={{ fontSize: 10.5, color: 'var(--text3)' }}>
              按关键词相关性排序 · 来自 {new Set(results.map((r) => r.sourceId)).size} 个书源
            </span>
          </div>
          <div className="result-list">
            {rankedResults.map((r) => {
              const onShelf = books.some((b) => b.title === r.name && b.author === r.author)
              const key = `${r.sourceId}-${r.bookUrl}-${r.name}`
              return (
                <div
                  className="result-row"
                  key={key}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleResultClick(r)}
                  onKeyDown={(e) => e.key === 'Enter' && handleResultClick(r)}
                >
                  <Cover src={r.coverUrl} title={r.name} />
                  <div className="result-info">
                    <div className="result-title">
                      <Highlight text={r.name} keyword={query} />
                      <span className="tag">{r.sourceName}</span>
                      {r.kind && <span className="tag">{r.kind.split(/[,，]/)[0]}</span>}
                      {onShelf && <span className="tag accent">已在书架</span>}
                    </div>
                    <div className="result-meta">
                      <span>{r.author}</span>
                      {r.lastChapter && <span>最新：{r.lastChapter}</span>}
                    </div>
                    {r.intro && <div className="result-intro">{r.intro}</div>}
                  </div>
                  <button
                    className="btn small ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleResultClick(r)
                    }}
                  >
                    {onShelf ? <Check size={13} /> : <Eye size={13} />}
                    {onShelf ? '详情' : '预览'}
                    <ChevronRight size={12} />
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      <div className="section-head" style={{ marginTop: 32 }}>
        <h2>
          我的书源<span className="count">{sources.length} 个 · {totalEnabled} 个启用</span>
        </h2>
        <button className="btn small ghost" onClick={importPack}>
          <Sparkles size={13} /> 一键导入示例包
        </button>
      </div>

      <div className="source-filter">
        <div className="search-row" style={{ margin: 0, flex: 1 }}>
          <Search size={15} />
          <input placeholder="搜索书源名称、网址或分组" value={sourceQuery} onChange={(e) => { setSourceQuery(e.target.value); setVisibleSources(40) }} />
          {sourceQuery && (
            <button onClick={() => setSourceQuery('')} aria-label="清空">
              <X size={14} />
            </button>
          )}
        </div>
        <button className={`btn small ${onlyEnabled ? 'primary' : 'ghost'}`} onClick={() => setOnlyEnabled((v) => !v)}>
          仅启用
        </button>
        {sourceQuery.trim() && (
          <button
            className="btn small ghost"
            onClick={() => {
              const q = sourceQuery.trim().toLowerCase()
              const ids = new Set(
                sources
                  .filter((x) => `${x.bookSourceName}${x.bookSourceUrl}${x.bookSourceGroup || ''}`.toLowerCase().includes(q))
                  .map((x) => x.id),
              )
              setAllSourcesEnabled(false)
              ids.forEach((id) => toggleSource(id))
              toast(`已启用筛选出的 ${ids.size} 个书源`)
            }}
          >
            启用筛选
          </button>
        )}
        <button
          className="btn small ghost"
          onClick={() => {
            setAllSourcesEnabled(true)
            toast(`已启用全部 ${sources.length} 个书源；搜索时每次最多并行 20 个`)
          }}
        >
          全部启用
        </button>
        <button className="btn small ghost" onClick={() => { setAllSourcesEnabled(false); toast('已停用全部第三方书源'); }}>
          全部停用
        </button>
      </div>

      {sources.length > 50 && (
        <div className="note-box" style={{ marginBottom: 12 }}>
          <Info size={14} style={{ flex: '0 0 auto', marginTop: 1 }} />
          <span>
            已导入 {sources.length} 个书源，为避免一次搜索发起数百个请求，批量源默认停用。可用上方搜索框筛选名称/网址/分组，再点「启用筛选」「全部启用」或单个开启。社区源规则会随站点改版失效，建议先测试 1–2 个源。
          </span>
        </div>
      )}

      <div className="source-list">
        {shownSources.slice(0, visibleSources).map((s) => {
          const caps = sourceCapabilities(s)
          return (
            <div className="source-card" key={s.id}>
              <div className="source-card-top">
                <div className="source-icon">
                  <Globe2 size={17} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="source-name">
                    {s.bookSourceName}
                    {s.builtin && <span className="tag accent">内置</span>}
                    {!s.enabled && <span className="tag">已停用</span>}
                  </div>
                  <div className="source-url">{s.bookSourceUrl || '本地内置数据源'}</div>
                </div>
                <Toggle on={s.enabled} onChange={() => toggleSource(s.id)} />
                {!s.builtin && (
                  <button className="icon-btn" aria-label="删除书源" onClick={() => setDeleteSource(s.id)}>
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              {s.bookSourceComment && <div className="source-note">{s.bookSourceComment}</div>}
              <div className="source-caps">
                {caps.map((c) => (
                  <span className="tag" key={c}>
                    {c}
                  </span>
                ))}
                <span className="tag">{s.bookSourceGroup || '未分组'}</span>
              </div>
            </div>
          )
        })}
        {shownSources.length > visibleSources && (
          <button className="btn ghost" style={{ margin: '6px auto 0', width: 200 }} onClick={() => setVisibleSources((v) => v + 60)}>
            显示更多（剩余 {shownSources.length - visibleSources}）
          </button>
        )}
        {shownSources.length === 0 && <p className="muted" style={{ textAlign: 'center', padding: '24px 0', fontSize: 12 }}>没有匹配的书源</p>}
      </div>

      <Sheet
        open={!!preview}
        onClose={closePreview}
        wide
        title="书籍预览"
        subtitle={preview ? `${preview.sourceName} · 来自在线书源` : ''}
        footer={
          preview ? (
            previewOnShelf ? (
              <>
                <button
                  className="btn primary"
                  onClick={() => {
                    const id = previewOnShelf.id
                    closePreview()
                    window.setTimeout(() => openReader(id), 120)
                  }}
                >
                  <BookOpen size={15} /> 开始阅读
                </button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    const id = previewOnShelf.id
                    closePreview()
                    window.setTimeout(() => openDetail(id), 120)
                  }}
                >
                  查看书架详情
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn primary"
                  disabled={!previewBook || previewLoading || previewAdding || !!previewError}
                  onClick={() => addPreviewToShelf(false)}
                >
                  {previewAdding ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
                  加入书架
                </button>
                <button
                  className="btn ghost"
                  disabled={!previewBook || previewLoading || previewAdding || !!previewError}
                  onClick={() => addPreviewToShelf(true)}
                >
                  加入并阅读
                </button>
              </>
            )
          ) : undefined
        }
      >
        {preview && (
          <>
            <div className="detail-hero">
              <Cover src={previewBook?.cover || preview.coverUrl} title={preview.name} className="detail-cover" />
              <div className="detail-info">
                <h2 className="detail-title">{preview.name}</h2>
                <div className="detail-author">
                  {preview.author}
                  {preview.lastChapter ? ` · 最新：${preview.lastChapter}` : ''}
                </div>
                <div className="detail-tags">
                  <span className="tag accent">在线书源</span>
                  <span className="tag">{preview.sourceName}</span>
                  {preview.kind
                    ?.split(/[,，\s]/)
                    .filter(Boolean)
                    .slice(0, 3)
                    .map((k) => (
                      <span className="tag" key={k}>
                        {k}
                      </span>
                    ))}
                  {previewOnShelf && <span className="tag accent">已在书架</span>}
                </div>
                <p className="detail-desc">
                  {(previewBook?.description && previewBook.description !== '来自在线书源' ? previewBook.description : '') ||
                    preview.intro ||
                    '这个书源没有提供简介。可以先加入书架，在阅读时抓取目录与正文。'}
                </p>
                <div className="detail-stats">
                  <div className="detail-stat">
                    <b>{previewBook ? previewBook.chapters.length : '—'}</b>
                    <span>章节</span>
                  </div>
                  <div className="detail-stat">
                    <b>{previewBook ? (previewBook.chapters[0]?.title ? '可读' : '—') : '…'}</b>
                    <span>目录状态</span>
                  </div>
                  <div className="detail-stat">
                    <b>{previewOnShelf ? '已收藏' : '未收藏'}</b>
                    <span>书架</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="preview-source-line">
              <Globe2 size={13} />
              <span>{preview.sourceName}</span>
              <span className="dot">·</span>
              <span className="preview-url">{preview.bookUrl || preview.sourceId}</span>
            </div>

            <div className="section-head" style={{ marginTop: 20 }}>
              <h2>
                目录预览
                {previewBook && <span className="count">{previewBook.chapters.length} 章</span>}
              </h2>
              <span style={{ fontSize: 10.5, color: 'var(--text3)' }}>
                {previewLoading ? '正在解析目录…' : previewError ? '目录获取失败' : '加入书架后可完整阅读'}
              </span>
            </div>

            {previewLoading ? (
              <div className="preview-state">
                <Loader2 size={22} className="spin" />
                <p>正在从书源获取目录，较大的书籍可能需要几秒钟…</p>
              </div>
            ) : previewError ? (
              <div className="preview-state error">
                <Wifi size={22} />
                <p>{previewError}</p>
                <button className="btn small ghost" onClick={() => openPreview(preview)}>
                  重新获取
                </button>
              </div>
            ) : previewBook ? (
              <>
                <div className="chapter-list preview-chapters">
                  {(previewExpanded ? previewBook.chapters : previewBook.chapters.slice(0, 12)).map((c, i) => (
                    <div className="chapter-row" key={`${c.title}-${i}`}>
                      <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                      <span className="name">{c.title}</span>
                      {i === 0 && <span className="tag">开始</span>}
                    </div>
                  ))}
                </div>
                {previewBook.chapters.length > 12 && (
                  <button
                    className="btn ghost"
                    style={{ width: '100%', marginTop: 10 }}
                    onClick={() => setPreviewExpanded((v) => !v)}
                  >
                    {previewExpanded ? '收起目录' : `展开全部 ${previewBook.chapters.length} 章`}
                  </button>
                )}
                {previewBook.chapters.length === 1 && previewBook.chapters[0].title === '正文' && (
                  <p className="rset-hint" style={{ color: 'var(--danger)' }}>
                    目录规则可能已失效，加入后可能只能读到书页正文。
                  </p>
                )}
              </>
            ) : null}

            <div className="note-box" style={{ marginTop: 16 }}>
              <ShieldCheck size={14} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>
                预览只在本次会话中抓取目录，不会自动加入书架。加入书架后，章节正文会在首次阅读时抓取并缓存到本机，之后可离线阅读。
              </span>
            </div>
          </>
        )}
      </Sheet>

      <Sheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入书源"
        subtitle="支持 Legado 单源或书源包 JSON"
        footer={
          tab === 'paste' ? (
            <button className="btn primary" onClick={() => doImport(pasteText, '书源')} disabled={!pasteText.trim()}>
              导入书源
            </button>
          ) : tab === 'url' ? (
            <button className="btn primary" onClick={importFromUrl} disabled={!sourceUrl.trim() || importing}>
              {importing ? <Loader2 size={15} className="spin" /> : <Link2 size={15} />} 从链接导入
            </button>
          ) : tab === 'pack' ? (
            <button className="btn primary" onClick={importPack} disabled={importing}>
              {importing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />} 导入示例书源包
            </button>
          ) : (
            <button className="btn primary" onClick={() => fileRef.current?.click()}>
              <Upload size={15} /> 选择 JSON 文件
            </button>
          )
        }
      >
        <div className="import-tabs">
          {[
            { key: 'paste', label: '粘贴 JSON' },
            { key: 'url', label: '订阅链接' },
            { key: 'file', label: '本地文件' },
            { key: 'pack', label: '示例包' },
          ].map((t) => (
            <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key as any)}>
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'paste' && (
          <>
            <textarea
              className="textarea"
              style={{ minHeight: 180, fontFamily: 'monospace', fontSize: 11 }}
              placeholder='粘贴 Legado 书源 JSON，例如：[{"bookSourceName":"...","bookSourceUrl":"...","ruleSearch":{...}}]'
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <p className="discover-note">
              <FileJson size={13} style={{ flex: '0 0 auto', marginTop: 1 }} />
              支持数组、单个对象，或包含 sources / bookSources 字段的书源包。重复书源会自动跳过。
            </p>
          </>
        )}

        {tab === 'url' && (
          <>
            <div className="field">
              <label>书源订阅地址</label>
              <input
                className="text-input"
                placeholder="https://example.com/sources.json"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
              />
            </div>
            <p className="discover-note">
              <Link2 size={13} style={{ flex: '0 0 auto', marginTop: 1 }} />
              订阅地址需要允许跨域访问；若失败，可在「我的 → 网络代理」配置代理后再试。
            </p>
          </>
        )}

        {tab === 'file' && (
          <>
            <div className="drop-zone" onClick={() => fileRef.current?.click()}>
              <div className="big-icon">
                <Upload size={22} />
              </div>
              <h4>选择书源 JSON 文件</h4>
              <p>支持 Legado 导出的 .json 书源包</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.txt"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) await doImport(await f.text(), '书源文件')
                e.target.value = ''
              }}
            />
          </>
        )}

        {tab === 'pack' && (
          <>
            <div className="note-box">
              <Sparkles size={14} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>
                内置示例书源包包含 3 个可直接使用的本地书源，分别演示 CSS 选择器、XPath 与 JSONPath 规则。导入后即可离线体验搜索、目录抓取与章节缓存。
              </span>
            </div>
            <div className="set-list" style={{ marginTop: 14 }}>
              {[
                { name: '纸间示例 · CSS 源', desc: 'HTML 页面 · CSS 选择器 · 本地离线' },
                { name: '纸间示例 · XPath 源', desc: 'HTML 页面 · XPath 规则 · 本地离线' },
                { name: '纸间示例 · JSON 源', desc: 'JSON API · JSONPath 规则 · 本地离线' },
              ].map((x) => (
                <div className="set-row" key={x.name}>
                  <div className="set-row-icon">
                    <Globe2 size={15} />
                  </div>
                  <div className="set-row-main">
                    <div className="set-row-title">{x.name}</div>
                    <div className="set-row-sub">{x.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Sheet>

      <Confirm
        open={!!deleteSource}
        onClose={() => setDeleteSource(null)}
        onConfirm={() => {
          if (deleteSource) {
            removeSource(deleteSource)
            toast('书源已移除')
          }
        }}
        title="移除这个书源？"
        text="只会删除规则，已加入书架的书籍与缓存不会受影响。"
        confirmText="移除"
      />
    </div>
  )
}
