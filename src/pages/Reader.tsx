import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  ChevronRight,
  Headphones,
  Highlighter,
  ListTree,
  Loader2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Square,
  StickyNote,
  Sun,
  Trash2,
  Volume2,
  WifiOff,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { FONT_MAP, readerPalette } from '../lib/readerTheme'
import { cleanChapterText, fetchChapter } from '../lib/sourceEngine'
import ReaderSettings from '../components/ReaderSettings'
import { Sheet, IconButton, SliderRow } from '../components/ui'
import type { Bookmark as BookmarkType } from '../types'

const PAGE_GAP = 48
const HIGHLIGHT_COLORS = [
  { color: '#F0C958', label: '琥珀' },
  { color: '#E8A9B0', label: '绯粉' },
  { color: '#A8D5BA', label: '青芽' },
  { color: '#A9C7E8', label: '雾蓝' },
]

export default function Reader() {
  const readerId = useUI((s) => s.readerId)
  const startAt = useUI((s) => s.readerStart)
  const closeReader = useUI((s) => s.closeReader)
  const toast = useUI((s) => s.toast)

  const books = useStore((s) => s.books)
  const progressMap = useStore((s) => s.progress)
  const settings = useStore((s) => s.reader)
  const setReader = useStore((s) => s.setReader)
  const setProgress = useStore((s) => s.setProgress)
  const addTime = useStore((s) => s.addTime)
  const cacheChapter = useStore((s) => s.cacheChapter)
  const bookmarks = useStore((s) => s.bookmarks)
  const addBookmark = useStore((s) => s.addBookmark)
  const updateBookmark = useStore((s) => s.updateBookmark)
  const removeBookmark = useStore((s) => s.removeBookmark)
  const sources = useStore((s) => s.sources)
  const proxyUrl = useStore((s) => s.app.proxyUrl)

  const book = books.find((b) => b.id === readerId)
  const saved = book ? progressMap[book.id] : undefined
  const isComic = book?.type === 'comic'

  const initialChapter = startAt?.chapter ?? saved?.chapterIndex ?? 0
  const initialPercent = startAt?.percent ?? saved?.chapterPercent ?? 0

  const [chapterIndex, setChapterIndex] = useState(initialChapter)
  const [page, setPage] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [clipSize, setClipSize] = useState({ w: 0, h: 0 })
  const [comicPage, setComicPage] = useState(
    startAt?.page ?? saved?.pageIndex ?? Math.round(initialPercent * Math.max(0, (book?.chapters[initialChapter]?.pages?.length || 1) - 1)),
  )
  const [showBars, setShowBars] = useState(true)
  const [tocOpen, setTocOpen] = useState(false)
  const [bookmarksOpen, setBookmarksOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [ttsOpen, setTtsOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [noteTarget, setNoteTarget] = useState<BookmarkType | null>(null)
  const [pendingHighlight, setPendingHighlight] = useState<{ text: string; percent: number } | null>(null)
  const [bubble, setBubble] = useState<{ x: number; y: number; text: string } | null>(null)
  const [loadingChapter, setLoadingChapter] = useState(false)
  const [chapterError, setChapterError] = useState('')
  const [ttsState, setTtsState] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [ttsChunk, setTtsChunk] = useState('')
  const [fading, setFading] = useState(false)
  const [percent, setPercent] = useState(initialPercent)
  const [imageTick, setImageTick] = useState(0)

  const stageRef = useRef<HTMLDivElement>(null)
  const clipRef = useRef<HTMLDivElement>(null)
  const flowRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const ratioRef = useRef(initialPercent)
  const tapTimer = useRef<number | null>(null)
  const lastTap = useRef(0)
  const suppressClick = useRef(false)
  const scrollTimer = useRef<number | null>(null)
  const touchStart = useRef<{ x: number; y: number; t: number } | null>(null)
  const ttsActive = useRef(false)
  const ttsChunks = useRef<string[]>([])
  const fadingRef = useRef(false)
  const imageTimer = useRef<number | null>(null)

  const chapter = book?.chapters[chapterIndex]
  const pages = chapter?.pages || []
  const rawContent = chapter?.content || ''
  const content = useMemo(
    () => (book?.format === '在线' && rawContent ? cleanChapterText(rawContent, chapter?.title) : rawContent),
    [book?.format, rawContent, chapter?.title],
  )
  const comicCount = pages.length

  const palette = useMemo(() => readerPalette(settings), [settings])
  const chapterBookmarks = useMemo(
    () => bookmarks.filter((b) => b.bookId === book?.id && b.chapterIndex === chapterIndex && b.text),
    [bookmarks, book?.id, chapterIndex],
  )
  const chapterImages = useMemo(() => new Map((chapter?.images || []).map((img) => [img.id, img])), [chapter?.images])

  const totalChapters = book?.chapters.length || 1
  const currentRatio = isComic
    ? comicCount > 1
      ? comicPage / (comicCount - 1)
      : 0
    : pageCount > 1
      ? page / (pageCount - 1)
      : 0
  const globalPct = Math.min(100, Math.round(((chapterIndex + percent) / totalChapters) * 100))

  /* ---------------- online chapter loading ---------------- */
  const loadOnlineChapter = useCallback(async () => {
    if (!book || !chapter || chapter.content || !chapter.url || !book.sourceId) return
    const source = sources.find((s) => s.id === book.sourceId)
    if (!source) return
    setLoadingChapter(true)
    setChapterError('')
    try {
      const text = await fetchChapter(source, chapter, proxyUrl)
      if (text) {
        cacheChapter(book.id, chapterIndex, text)
      } else {
        setChapterError(`书源「${source.bookSourceName}」没有返回正文，可能是规则失效、站点改版或需要登录。`)
      }
    } catch (e: any) {
      setChapterError(e?.message === 'Failed to fetch' ? '网络请求被跨域策略拦截，请在「我的」中配置网络代理。' : e?.message || '章节加载失败')
    }
    setLoadingChapter(false)
  }, [book, chapter, chapterIndex, sources, proxyUrl, cacheChapter])

  useEffect(() => {
    setChapterError('')
    if (book && chapter && !chapter.content && chapter.url && book.sourceId) loadOnlineChapter()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id, chapterIndex])

  /* ---------------- measure ---------------- */
  useLayoutEffect(() => {
    const el = clipRef.current
    if (!el || settings.mode !== 'page' || isComic) return
    const update = () => {
      const cs = getComputedStyle(el)
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      setClipSize((prev) => (Math.abs(prev.w - w) > 1 || Math.abs(prev.h - h) > 1 ? { w, h } : prev))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [settings.mode, settings.margin, isComic])

  useLayoutEffect(() => {
    if (settings.mode !== 'page' || isComic || !flowRef.current || !clipSize.w) return
    const el = flowRef.current
    const count = Math.max(1, Math.round((el.scrollWidth + PAGE_GAP) / (clipSize.w + PAGE_GAP)))
    setPageCount(count)
    const target = Math.max(0, Math.min(count - 1, Math.round(ratioRef.current * (count - 1))))
    setPage(target)
  }, [
    chapterIndex,
    content,
    clipSize.w,
    clipSize.h,
    settings.mode,
    isComic,
    settings.fontSize,
    settings.lineHeight,
    settings.fontFamily,
    settings.fontWeight,
    settings.paragraphSpacing,
    settings.indent,
    settings.letterSpacing,
    settings.align,
    imageTick,
  ])

  useEffect(() => {
    if (isComic) {
      setPageCount(comicCount || 1)
    }
  }, [comicCount, isComic])

  /* ---------------- restore scroll ---------------- */
  useEffect(() => {
    if (settings.mode !== 'scroll') return
    const el = scrollRef.current
    if (!el) return
    requestAnimationFrame(() => {
      const max = Math.max(0, el.scrollHeight - el.clientHeight)
      el.scrollTop = ratioRef.current * max
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.mode, chapterIndex, content])

  /* ---------------- progress save ---------------- */
  const saveProgress = useCallback(
    (idx: number, ratio: number, pageIdx?: number) => {
      if (!book) return
      ratioRef.current = Math.max(0, Math.min(1, ratio))
      setProgress(book.id, idx, ratioRef.current, pageIdx)
    },
    [book, setProgress],
  )

  /* ---------------- navigation ---------------- */
  const stopTts = useCallback(() => {
    ttsActive.current = false
    ttsChunks.current = []
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    setTtsState('idle')
    setTtsChunk('')
  }, [])

  const exitReader = useCallback(() => {
    if (book) saveProgress(chapterIndex, ratioRef.current, isComic ? comicPage : undefined)
    stopTts()
    closeReader()
  }, [book, chapterIndex, comicPage, isComic, saveProgress, stopTts, closeReader])

  const gotoChapter = useCallback(
    (idx: number, ratio = 0, pageIdx = 0, save = true) => {
      if (!book) return
      if (idx < 0 || idx >= book.chapters.length) {
        toast(idx < 0 ? '已经是第一章了' : '已经是最后一章了', 'info')
        return
      }
      stopTts()
      ratioRef.current = ratio
      setPercent(ratio)
      setChapterIndex(idx)
      setPage(0)
      setComicPage(pageIdx)
      setBubble(null)
      if (save) saveProgress(idx, ratio, pageIdx)
      setShowBars(true)
    },
    [book, saveProgress, stopTts, toast],
  )

  const applyPage = useCallback(
    (next: number, count: number, idx: number) => {
      const ratio = count > 1 ? next / (count - 1) : 0
      if (settings.transition === 'fade') {
        if (fadingRef.current) return
        fadingRef.current = true
        setFading(true)
        window.setTimeout(() => {
          setPage(next)
          setPercent(ratio)
          saveProgress(idx, ratio)
          setFading(false)
          window.setTimeout(() => {
            fadingRef.current = false
          }, 160)
        }, Math.min(140, settings.animSpeed * 0.45))
        return
      }
      setPage(next)
      setPercent(ratio)
      saveProgress(idx, ratio)
    },
    [saveProgress, settings.transition, settings.animSpeed],
  )

  const nextPage = useCallback(() => {
    if (!book) return
    if (settings.mode === 'scroll') {
      const el = scrollRef.current
      if (!el) return
      el.scrollBy({ top: el.clientHeight * 0.86, behavior: settings.transition === 'none' ? 'auto' : 'smooth' })
      return
    }
    if (isComic) {
      if (comicPage < comicCount - 1) {
        const next = comicPage + 1
        setComicPage(next)
        setPercent(comicCount > 1 ? next / (comicCount - 1) : 0)
        saveProgress(chapterIndex, comicCount > 1 ? next / (comicCount - 1) : 0, next)
      } else if (chapterIndex < (book.chapters.length || 1) - 1) {
        gotoChapter(chapterIndex + 1, 0, 0)
      } else {
        toast('已经是最后一页了', 'info')
      }
      return
    }
    if (page < pageCount - 1) {
      applyPage(page + 1, pageCount, chapterIndex)
    } else if (chapterIndex < book.chapters.length - 1) {
      gotoChapter(chapterIndex + 1, 0, 0)
    } else {
      toast('已经是最后一章了', 'info')
    }
  }, [book, settings.mode, settings.transition, isComic, comicPage, comicCount, chapterIndex, page, pageCount, gotoChapter, applyPage, saveProgress, toast])

  const prevPage = useCallback(() => {
    if (!book) return
    if (settings.mode === 'scroll') {
      const el = scrollRef.current
      if (!el) return
      el.scrollBy({ top: -el.clientHeight * 0.86, behavior: settings.transition === 'none' ? 'auto' : 'smooth' })
      return
    }
    if (isComic) {
      if (comicPage > 0) {
        const next = comicPage - 1
        setComicPage(next)
        setPercent(comicCount > 1 ? next / (comicCount - 1) : 0)
        saveProgress(chapterIndex, comicCount > 1 ? next / (comicCount - 1) : 0, next)
      } else if (chapterIndex > 0) {
        const pc = book.chapters[chapterIndex - 1]?.pages?.length || 1
        gotoChapter(chapterIndex - 1, 1, pc - 1)
      }
      return
    }
    if (page > 0) {
      applyPage(page - 1, pageCount, chapterIndex)
    } else if (chapterIndex > 0) {
      gotoChapter(chapterIndex - 1, 1, 0)
    } else {
      toast('已经是第一页了', 'info')
    }
  }, [book, settings.mode, settings.transition, isComic, comicPage, comicCount, chapterIndex, page, pageCount, gotoChapter, applyPage, saveProgress, toast])

  /* ---------------- tap zones ---------------- */
  const handleZone = (clientX: number) => {
    const w = window.innerWidth
    const x = clientX / w
    const zone = settings.tapZone
    if (zone === 'off') {
      setShowBars((v) => !v)
      return
    }
    if (zone === 'two') {
      x < 0.5 ? prevPage() : nextPage()
      return
    }
    if (zone === 'right') {
      x > 0.55 ? nextPage() : setShowBars((v) => !v)
      return
    }
    if (x < 0.3) prevPage()
    else if (x > 0.7) nextPage()
    else setShowBars((v) => !v)
  }

  const onStageClick = (e: React.MouseEvent) => {
    if (suppressClick.current) return
    if (window.getSelection()?.toString().trim()) return
    if (bubble) return
    if (tapTimer.current) window.clearTimeout(tapTimer.current)
    const x = e.clientX
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null
      handleZone(x)
    }, 210)
  }

  const onDouble = () => {
    if (tapTimer.current) {
      window.clearTimeout(tapTimer.current)
      tapTimer.current = null
    }
    setShowBars((v) => !v)
  }

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    touchStart.current = { x: t.clientX, y: t.clientY, t: Date.now() }
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    touchStart.current = null
    if (settings.mode === 'page' && Math.abs(dx) > 46 && Math.abs(dy) < 60) {
      suppressClick.current = true
      window.setTimeout(() => (suppressClick.current = false), 350)
      dx < 0 ? nextPage() : prevPage()
    }
  }

  /* ---------------- selection ---------------- */
  useEffect(() => {
    if (!bubble) return
    const hide = (e: MouseEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('.selection-bubble')) return
      const sel = window.getSelection()?.toString().trim()
      if (!sel) {
        setBubble(null)
        window.getSelection()?.removeAllRanges()
      }
    }
    window.addEventListener('mousedown', hide)
    return () => window.removeEventListener('mousedown', hide)
  }, [bubble])

  const onSelectText = () => {
    window.setTimeout(() => {
      const sel = window.getSelection()
      const text = sel?.toString().trim()
      if (!text || text.length < 2) {
        return
      }
      const range = sel!.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      setBubble({ x: rect.left + rect.width / 2, y: rect.top, text })
    }, 20)
  }

  const saveHighlight = (color: string, note?: string) => {
    if (!book || !bubble) return
    if (book.type === 'comic') return
    const p = pageCount > 1 ? page / (pageCount - 1) : percent
    addBookmark({
      id: `bm-${Date.now()}`,
      bookId: book.id,
      chapterIndex,
      chapterPercent: p,
      text: bubble.text,
      note,
      color,
      createdAt: Date.now(),
    })
    setBubble(null)
    window.getSelection()?.removeAllRanges()
    toast(note ? '已保存笔记' : '已高亮')
  }

  const addCurrentBookmark = () => {
    if (!book) return
    const plain = (isComic ? `第 ${comicPage + 1} 页` : content.replace(/\s+/g, ' ')).trim()
    let excerpt = plain
    if (plain && !isComic) {
      const at = Math.floor((pageCount > 1 ? page / (pageCount - 1) : percent) * plain.length)
      excerpt = plain.slice(Math.max(0, at - 8), Math.min(plain.length, at + 64))
    }
    addBookmark({
      id: `bm-${Date.now()}`,
      bookId: book.id,
      chapterIndex,
      chapterPercent: isComic ? (comicCount > 1 ? comicPage / (comicCount - 1) : 0) : pageCount > 1 ? page / (pageCount - 1) : 0,
      text: excerpt || chapter?.title || '书签',
      color: HIGHLIGHT_COLORS[0].color,
      createdAt: Date.now(),
    })
    toast('已添加书签')
  }

  const jumpToBookmark = (bm: BookmarkType) => {
    gotoChapter(bm.chapterIndex, bm.chapterPercent, Math.round(bm.chapterPercent * Math.max(0, (book?.chapters[bm.chapterIndex]?.pages?.length || 1) - 1)))
    setBookmarksOpen(false)
  }

  const openNoteFor = (bm: BookmarkType) => {
    setNoteTarget(bm)
    setNoteText(bm.note || '')
    setNoteOpen(true)
    setBubble(null)
  }

  const saveNote = () => {
    if (noteTarget) {
      updateBookmark(noteTarget.id, { note: noteText.trim() || undefined })
      toast('笔记已更新')
    } else if (pendingHighlight) {
      addBookmark({
        id: `bm-${Date.now()}`,
        bookId: book!.id,
        chapterIndex,
        chapterPercent: pendingHighlight.percent,
        text: pendingHighlight.text,
        note: noteText.trim() || undefined,
        color: HIGHLIGHT_COLORS[0].color,
        createdAt: Date.now(),
      })
      toast('已保存笔记')
    }
    setNoteOpen(false)
    setNoteTarget(null)
    setPendingHighlight(null)
    setNoteText('')
    window.getSelection()?.removeAllRanges()
  }

  /* ---------------- TTS ---------------- */
  const speakChunk = useCallback((chunks: string[], i: number) => {
    if (!ttsActive.current) return
    if (i >= chunks.length) {
      ttsActive.current = false
      setTtsState('idle')
      setTtsChunk('')
      return
    }
    const st = useStore.getState().reader
    const u = new SpeechSynthesisUtterance(chunks[i])
    u.lang = 'zh-CN'
    u.rate = st.ttsRate
    u.pitch = st.ttsPitch
    const voice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === st.ttsVoice)
    if (voice) u.voice = voice
    u.onend = () => speakChunk(chunks, i + 1)
    u.onerror = () => {
      if (ttsActive.current) {
        ttsActive.current = false
        setTtsState('idle')
        setTtsChunk('')
      }
    }
    setTtsChunk(chunks[i])
    window.speechSynthesis.speak(u)
  }, [])

  const startTts = () => {
    if (!('speechSynthesis' in window)) {
      toast('当前浏览器不支持系统朗读', 'error')
      return
    }
    const plain = content.replace(/\s+/g, ' ').trim()
    if (!plain) {
      toast('本章暂无可朗读内容', 'error')
      return
    }
    window.speechSynthesis.cancel()
    const chunks = plain.match(/[^。！？!?；;]{1,80}[。！？!?；;]?/g)?.map((s) => s.trim()).filter(Boolean) || [plain]
    ttsChunks.current = chunks
    ttsActive.current = true
    setTtsState('playing')
    speakChunk(chunks, 0)
  }

  const toggleTtsPause = () => {
    if (ttsState === 'playing') {
      window.speechSynthesis.pause()
      setTtsState('paused')
    } else if (ttsState === 'paused') {
      window.speechSynthesis.resume()
      setTtsState('playing')
    } else {
      startTts()
    }
  }

  useEffect(() => () => stopTts(), [stopTts])

  useEffect(() => {
    stopTts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIndex])

  /* ---------------- wake lock + timing ---------------- */
  useEffect(() => {
    if (!settings.keepAwake || !('wakeLock' in navigator)) return
    let sentinel: any = null
    let disposed = false
    const request = async () => {
      try {
        sentinel = await (navigator as any).wakeLock.request('screen')
      } catch {
        /* ignore */
      }
    }
    request()
    const onVis = () => {
      if (document.visibilityState === 'visible' && !disposed) request()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVis)
      sentinel?.release?.()
    }
  }, [settings.keepAwake])

  // 阅读时长统计：按真实经过时间累计
  // 注意依赖只能是 book.id —— 翻页会更新 books 数组（lastReadAt），
  // 若依赖整个 book 对象，计时器每翻一页就被重置，时长永远记不上。
  useEffect(() => {
    const bookId = book?.id
    if (!bookId) return
    let last = Date.now()

    const flush = () => {
      const now = Date.now()
      const delta = Math.round((now - last) / 1000)
      last = now
      if (delta > 0) addTime(bookId, Math.min(delta, 180))
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') flush()
      else last = Date.now()
    }, 15000)

    const onVis = () => {
      if (document.visibilityState === 'visible') last = Date.now()
      else flush()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', flush)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [book?.id, addTime])

  /* ---------------- keyboard ---------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (noteOpen) setNoteOpen(false)
        else if (settingsOpen) setSettingsOpen(false)
        else if (tocOpen) setTocOpen(false)
        else if (bookmarksOpen) setBookmarksOpen(false)
        else if (ttsOpen) setTtsOpen(false)
        else exitReader()
        return
      }
      if (noteOpen || settingsOpen || tocOpen || bookmarksOpen || ttsOpen) return
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault()
        nextPage()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prevPage()
      } else if (e.key.toLowerCase() === 'f') {
        setShowBars((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nextPage, prevPage, exitReader, noteOpen, settingsOpen, tocOpen, bookmarksOpen, ttsOpen])

  /* ---------------- auto hide ---------------- */
  const anySheet = tocOpen || bookmarksOpen || settingsOpen || ttsOpen || noteOpen
  useEffect(() => {
    if (!showBars || anySheet || !settings.autoHide) return
    const t = window.setTimeout(() => setShowBars(false), settings.autoHide * 1000)
    return () => window.clearTimeout(t)
  }, [showBars, anySheet, settings.autoHide, chapterIndex, page, comicPage, content])

  /* ---------------- scroll progress ---------------- */
  const onScroll = () => {
    const el = scrollRef.current
    if (!el || !book) return
    const max = Math.max(1, el.scrollHeight - el.clientHeight)
    const ratio = Math.max(0, Math.min(1, el.scrollTop / max))
    ratioRef.current = ratio
    setPercent(ratio)
    if (scrollTimer.current) window.clearTimeout(scrollTimer.current)
    scrollTimer.current = window.setTimeout(() => saveProgress(chapterIndex, ratio), 320)
  }

  const toggleQuickTheme = () => {
    const next = settings.theme === 'paper' ? 'night' : settings.theme === 'eye' ? 'night' : 'paper'
    setReader({ theme: next })
  }

  if (!book) {
    return (
      <div className="reader" style={{ display: 'grid', placeItems: 'center' }}>
        <button className="btn ghost" onClick={closeReader}>
          返回书架
        </button>
      </div>
    )
  }

  const currentChapterTitle = chapter?.title || '正文'
  const footerLeft = `${chapterIndex + 1} / ${book.chapters.length} ${isComic ? '话' : '章'}`
  const footerMid = settings.mode === 'page' ? (isComic ? `${comicPage + 1} / ${comicCount} 页` : `${page + 1} / ${pageCount} 页`) : ''
  const paragraphs = content.split(/\n+/).filter((p) => p.trim())

  const onIllustrationLoad = () => {
    if (imageTimer.current) window.clearTimeout(imageTimer.current)
    imageTimer.current = window.setTimeout(() => setImageTick((v) => v + 1), 120)
  }

  const renderWithHighlights = (text: string) => {
    const hits: { start: number; end: number; color: string; note?: string }[] = []
    for (const bm of chapterBookmarks) {
      if (!bm.text || bm.text.length < 2) continue
      const i = text.indexOf(bm.text)
      if (i < 0) continue
      const end = i + bm.text.length
      if (hits.some((h) => i < h.end && end > h.start)) continue
      hits.push({ start: i, end, color: bm.color, note: bm.note })
    }
    if (!hits.length) return text
    hits.sort((a, b) => a.start - b.start)
    const out: React.ReactNode[] = []
    let cursor = 0
    hits.forEach((h, i) => {
      if (h.start > cursor) out.push(text.slice(cursor, h.start))
      out.push(
        <mark key={i} style={{ background: `${h.color}66` }} title={h.note || '高亮'}>
          {text.slice(h.start, h.end)}
        </mark>,
      )
      cursor = h.end
    })
    if (cursor < text.length) out.push(text.slice(cursor))
    return out
  }

  const renderParagraph = (text: string) => {
    if (!text.includes('[[zjimg:')) return renderWithHighlights(text)
    const tokens = text.split(/(\[\[zjimg:[^\]]+\]\])/g).filter((part) => part !== '')
    return tokens.map((part, i) => {
      const m = part.match(/^\[\[zjimg:([^\]]+)\]\]$/)
      if (!m) return <span key={`t-${i}`}>{renderWithHighlights(part)}</span>
      const img = chapterImages.get(m[1])
      if (!img) return null
      return (
        <span className="chapter-illustration" key={`img-${img.id}-${i}`}>
          <img src={img.src} alt={img.alt || '插图'} loading="eager" decoding="async" onLoad={onIllustrationLoad} />
        </span>
      )
    })
  }

  const readerVars = {
    '--r-bg': palette.bg,
    '--r-text': palette.text,
    '--r-muted': palette.muted,
    '--r-line': palette.line,
    '--r-panel': palette.panel,
    '--r-fill': palette.fill,
    '--r-fill-2': palette.fill2,
    '--r-accent': 'var(--accent)',
    '--rf': FONT_MAP[settings.fontFamily] || FONT_MAP.serif,
    '--rfs': `${settings.fontSize}px`,
    '--rw': settings.fontWeight,
    '--rlh': settings.lineHeight,
    '--rpara': `${settings.paragraphSpacing}px`,
    '--rindent': `${settings.indent}em`,
    '--rls': `${settings.letterSpacing}px`,
    '--ralign': settings.align,
    '--rm': `min(${settings.margin}px, 9vw)`,
    '--ranim': `${settings.animSpeed}ms`,
    '--page-gap': `${PAGE_GAP}px`,
  } as React.CSSProperties

  return (
    <div className="reader" style={readerVars}>
      {settings.bgImage && (
        <>
          <div className="reader-bg" style={{ backgroundImage: `url(${settings.bgImage})` }} />
          <div className="reader-veil" style={{ background: palette.bg }} />
        </>
      )}

      <div className="reader-stage" ref={stageRef} onClick={onStageClick} onDoubleClick={onDouble} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {isComic ? (
          settings.mode === 'scroll' ? (
            <div className="comic-scroll" ref={scrollRef} onScroll={onScroll} onClick={(e) => e.stopPropagation()}>
              {pages.map((p, i) => (
                <img key={i} src={p} alt={`第 ${i + 1} 页`} loading="lazy" draggable={false} />
              ))}
              {chapterIndex < book.chapters.length - 1 && (
                <button className="chapter-end" onClick={() => gotoChapter(chapterIndex + 1, 0, 0)}>
                  下一话 <ChevronRight size={14} />
                </button>
              )}
            </div>
          ) : settings.transition === 'fade' ? (
            <div className="comic-single" key={`${chapterIndex}-${comicPage}`} onClick={() => undefined}>
              <img src={pages[comicPage]} alt="" draggable={false} />
            </div>
          ) : (
            <div
              className={`comic-track ${settings.transition === 'slide' ? 'anim-slide' : ''}`}
              style={{ transform: `translateX(-${comicPage * 100}%)` }}
            >
              {pages.map((p, i) => (
                <div className="comic-page" key={i}>
                  <img src={p} alt={`第 ${i + 1} 页`} loading={i > 1 ? 'lazy' : 'eager'} draggable={false} />
                </div>
              ))}
            </div>
          )
        ) : settings.mode === 'page' ? (
          <div className="page-clip" ref={clipRef} onMouseUp={onSelectText}>
            <div className="page-fade" style={{ opacity: fading ? 0 : 1, transition: `opacity ${Math.min(180, settings.animSpeed)}ms ease` }}>
              <div
                ref={flowRef}
                className={`novel-flow ${settings.transition === 'slide' ? 'anim-slide' : settings.transition === 'fade' ? '' : ''}`}
                style={{
                  width: clipSize.w || undefined,
                  height: clipSize.h || undefined,
                  columnWidth: clipSize.w || undefined,
                  transform: `translateX(-${page * (clipSize.w + PAGE_GAP)}px)`,
                }}
              >
                <h2>{chapter?.title}</h2>
                {loadingChapter && (
                  <div style={{ height: 200, display: 'grid', placeItems: 'center' }}>
                    <Loader2 className="spin" size={22} />
                  </div>
                )}
                {chapterError ? (
                  <div className="reader-error" style={{ columnSpan: 'all' }}>
                    <WifiOff size={20} />
                    <p>{chapterError}</p>
                    <button className="btn small ghost" onClick={loadOnlineChapter}>
                      重试
                    </button>
                    {chapter?.url && !chapter.url.startsWith('data:') && (
                      <a className="btn small ghost" href={chapter.url} target="_blank" rel="noreferrer">
                        打开原网页
                      </a>
                    )}
                  </div>
                ) : (
                  paragraphs.map((p, i) => (
                    <p key={i} className={`${i === 0 ? 'no-indent' : ''} ${p.includes('[[zjimg:') ? 'has-illustration' : ''}`}>
                      {renderParagraph(p)}
                    </p>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="reader-scroll" ref={scrollRef} onScroll={onScroll} onMouseUp={onSelectText}>
            <div className="novel-flow">
              <h2>{chapter?.title}</h2>
              {loadingChapter && (
                <div style={{ height: 200, display: 'grid', placeItems: 'center' }}>
                  <Loader2 className="spin" size={22} />
                </div>
              )}
              {chapterError ? (
                <div className="reader-error">
                  <WifiOff size={20} />
                  <p>{chapterError}</p>
                  <button className="btn small ghost" onClick={loadOnlineChapter}>
                    重试
                  </button>
                  {chapter?.url && !chapter.url.startsWith('data:') && (
                    <a className="btn small ghost" href={chapter.url} target="_blank" rel="noreferrer">
                      打开原网页
                    </a>
                  )}
                </div>
              ) : (
                paragraphs.map((p, i) => (
                  <p key={i} className={`${i === 0 ? 'no-indent' : ''} ${p.includes('[[zjimg:') ? 'has-illustration' : ''}`}>
                    {renderParagraph(p)}
                  </p>
                ))
              )}
            </div>
            {chapterIndex < book.chapters.length - 1 && (
              <button className="chapter-end" onClick={() => gotoChapter(chapterIndex + 1, 0, 0)}>
                下一章 <ChevronRight size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="reader-dim" style={{ opacity: 1 - settings.brightness, zIndex: 34 }} />

      {settings.showFooter && !showBars && (
        <div className="reader-footer" style={{ bottom: 12 }}>
          <span>{footerLeft}</span>
          <span>{footerMid}</span>
          <span>{globalPct}%</span>
        </div>
      )}

      <div className={`reader-topbar ${showBars ? '' : 'hidden'}`}>
        <IconButton label="返回书架" onClick={exitReader}>
          <ArrowLeft size={20} />
        </IconButton>
        <div className="reader-title">
          <b>{book.title}</b>
          <span>
            {currentChapterTitle} · {globalPct}%
          </span>
        </div>
        <IconButton label="添加书签" onClick={addCurrentBookmark}>
          <BookmarkPlus size={19} />
        </IconButton>
        <IconButton label="目录" onClick={() => setTocOpen(true)}>
          <ListTree size={19} />
        </IconButton>
      </div>

      {ttsState !== 'idle' && (
        <div className="tts-pill">
          <Volume2 size={14} />
          <span className="txt">{ttsChunk || '朗读中'}</span>
          <button aria-label="暂停或继续" onClick={toggleTtsPause}>
            {ttsState === 'paused' ? <Play size={13} /> : <Pause size={13} />}
          </button>
          <button aria-label="停止朗读" onClick={stopTts}>
            <Square size={11} />
          </button>
        </div>
      )}

      <div className={`reader-bottombar ${showBars ? '' : 'hidden'}`}>
        <div className="reader-progress-row">
          <span style={{ minWidth: 42 }}>
            {settings.mode === 'scroll'
              ? `${chapterIndex + 1}/${book.chapters.length} ${isComic ? '话' : '章'}`
              : isComic
                ? `${comicPage + 1}/${comicCount} 页`
                : `${page + 1}/${pageCount} 页`}
          </span>
          <div className="pbar" onClick={(e) => e.stopPropagation()}>
            <span style={{ width: `${Math.round(percent * 100)}%` }} />
          </div>
          <span>{Math.round(percent * 100)}%</span>
        </div>
        <div className="reader-tools">
          <button className="reader-tool" onClick={() => setTocOpen(true)}>
            <ListTree size={19} strokeWidth={1.7} />
            <span>目录</span>
          </button>
          <button className="reader-tool" onClick={() => setBookmarksOpen(true)}>
            <Bookmark size={19} strokeWidth={1.7} />
            <span>书签</span>
          </button>
          {!isComic && (
            <button className={`reader-tool ${ttsState !== 'idle' ? 'on' : ''}`} onClick={() => setTtsOpen(true)}>
              <Headphones size={19} strokeWidth={1.7} />
              <span>朗读</span>
            </button>
          )}
          <button className="reader-tool" onClick={toggleQuickTheme}>
            {settings.theme === 'night' || settings.theme === 'black' ? <Sun size={19} strokeWidth={1.7} /> : <Moon size={19} strokeWidth={1.7} />}
            <span>{settings.theme === 'night' || settings.theme === 'black' ? '日间' : '夜间'}</span>
          </button>
          <button className="reader-tool" onClick={() => setSettingsOpen(true)}>
            <span className="aa">Aa</span>
            <span>设置</span>
          </button>
        </div>
      </div>

      {bubble && (
        <div className="selection-bubble" style={{ left: bubble.x, top: bubble.y }} onMouseDown={(e) => e.stopPropagation()}>
          {HIGHLIGHT_COLORS.map((c) => (
            <button key={c.color} aria-label={`高亮 ${c.label}`} onClick={() => saveHighlight(c.color)}>
              <span style={{ width: 13, height: 13, borderRadius: '50%', background: c.color, display: 'block' }} />
            </button>
          ))}
          <span className="sep" />
          <button
            onClick={() => {
              setPendingHighlight({
                text: bubble.text,
                percent: pageCount > 1 ? page / (pageCount - 1) : percent,
              })
              setNoteTarget(null)
              setNoteText('')
              setNoteOpen(true)
              setBubble(null)
            }}
          >
            <StickyNote size={12} /> 笔记
          </button>
        </div>
      )}

      <Sheet
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        title="目录"
        subtitle={`${book.chapters.length} ${isComic ? '话' : '章'} · ${book.title}`}
        classN="reader-panel"
        style={readerVars}
      >
        {isComic ? (
          <div className="toc-pages">
            {pages.map((p, i) => (
              <button
                key={i}
                className={`toc-page ${comicPage === i ? 'on' : ''}`}
                onClick={() => {
                  setComicPage(i)
                  const ratio = comicCount > 1 ? i / (comicCount - 1) : 0
                  setPercent(ratio)
                  saveProgress(chapterIndex, ratio, i)
                  setTocOpen(false)
                }}
              >
                <img src={p} alt="" loading="lazy" />
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="toc-list">
            {book.chapters.map((c, i) => (
              <button
                key={i}
                className={`toc-item ${i === chapterIndex ? 'on' : ''}`}
                onClick={() => {
                  gotoChapter(i, 0, 0)
                  setTocOpen(false)
                }}
              >
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="name">{c.title}</span>
                {i === chapterIndex && <span style={{ fontSize: 10 }}>{Math.round(percent * 100)}%</span>}
              </button>
            ))}
          </div>
        )}
        {isComic && book.chapters.length > 1 && (
          <div style={{ marginTop: 18 }}>
            <div className="rset-title">分话</div>
            {book.chapters.map((c, i) => (
              <button
                key={i}
                className={`toc-item ${i === chapterIndex ? 'on' : ''}`}
                onClick={() => {
                  gotoChapter(i, 0, 0)
                  setTocOpen(false)
                }}
              >
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="name">{c.title}</span>
              </button>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet
        open={bookmarksOpen}
        onClose={() => setBookmarksOpen(false)}
        title="书签与笔记"
        subtitle={`${bookmarks.filter((b) => b.bookId === book.id).length} 条记录 · 当前章节 ${chapterBookmarks.length} 条`}
        classN="reader-panel"
        style={readerVars}
        footer={
          <button className="btn primary" onClick={addCurrentBookmark}>
            <BookmarkPlus size={15} /> 在当前位置添加书签
          </button>
        }
      >
        {bookmarks.filter((b) => b.bookId === book.id).length === 0 ? (
          <div className="empty" style={{ padding: '40px 20px' }}>
            <div className="empty-icon">
              <Highlighter size={22} />
            </div>
            <h3>还没有书签</h3>
            <p>在正文中选中文字即可高亮或写笔记，也可以直接为当前位置添加书签。</p>
          </div>
        ) : (
          bookmarks
            .filter((b) => b.bookId === book.id)
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((bm) => (
              <div className="bm-item" key={bm.id}>
                <div className="bm-top">
                  <span style={{ width: 6, height: 6, borderRadius: 2, background: bm.color, display: 'inline-block' }} />
                  <span>{book.chapters[bm.chapterIndex]?.title || '未知章节'}</span>
                  <span style={{ marginLeft: 'auto' }}>{new Date(bm.createdAt).toLocaleDateString('zh-CN')}</span>
                </div>
                <div className="bm-text">
                  <mark style={{ background: `${bm.color}55` }}>{bm.text}</mark>
                </div>
                {bm.note && (
                  <div className="bm-note">
                    <StickyNote size={11} style={{ flex: '0 0 auto', marginTop: 2 }} />
                    {bm.note}
                  </div>
                )}
                <div className="bm-actions">
                  <button onClick={() => jumpToBookmark(bm)}>跳转</button>
                  <button onClick={() => openNoteFor(bm)}>{bm.note ? '编辑笔记' : '添加笔记'}</button>
                  <button onClick={() => removeBookmark(bm.id)} style={{ color: '#D97070' }}>
                    删除
                  </button>
                </div>
              </div>
            ))
        )}
      </Sheet>

      <Sheet
        open={noteOpen}
        onClose={() => {
          setNoteOpen(false)
          setNoteTarget(null)
          setPendingHighlight(null)
        }}
        title={noteTarget?.note ? '编辑笔记' : '添加笔记'}
        subtitle="笔记只会保存在本机"
        classN="reader-panel"
        style={readerVars}
        footer={
          <button className="btn primary" onClick={saveNote}>
            保存笔记
          </button>
        }
      >
        {(noteTarget || pendingHighlight) && (
          <div className="bm-text" style={{ marginBottom: 14 }}>
            <mark style={{ background: `${HIGHLIGHT_COLORS[0].color}55` }}>{noteTarget?.text || pendingHighlight?.text}</mark>
          </div>
        )}
        <textarea
          className="textarea"
          autoFocus
          placeholder="写下此刻的想法…"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          style={{ background: 'var(--r-fill)', borderColor: 'var(--r-line)', color: 'var(--r-text)', minHeight: 130 }}
        />
      </Sheet>

      <Sheet
        open={ttsOpen}
        onClose={() => setTtsOpen(false)}
        title="朗读"
        subtitle={ttsState === 'idle' ? '使用系统语音，离线可用' : ttsState === 'paused' ? '已暂停' : '正在朗读'}
        classN="reader-panel"
        style={readerVars}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16 }}>
          <button className="btn primary" style={{ flex: 1, height: 44 }} onClick={toggleTtsPause}>
            {ttsState === 'playing' ? <Pause size={16} /> : <Play size={16} />}
            {ttsState === 'idle' ? '开始朗读本章' : ttsState === 'paused' ? '继续朗读' : '暂停'}
          </button>
          <button className="icon-btn" style={{ width: 44, height: 44 }} onClick={stopTts} aria-label="停止">
            <Square size={16} />
          </button>
        </div>
        {ttsChunk && (
          <div className="note-box" style={{ background: 'var(--r-fill)', color: 'var(--r-text)', lineHeight: 1.8, marginBottom: 16 }}>
            <Volume2 size={14} style={{ flex: '0 0 auto', marginTop: 2 }} />
            {ttsChunk}
          </div>
        )}
        <div className="rset-sliders">
          <SliderRow
            label="语速"
            value={settings.ttsRate}
            min={0.5}
            max={2}
            step={0.1}
            onChange={(v) => setReader({ ttsRate: v })}
            format={(v) => `${v.toFixed(1)}×`}
          />
          <SliderRow
            label="音调"
            value={settings.ttsPitch}
            min={0.5}
            max={2}
            step={0.1}
            onChange={(v) => setReader({ ttsPitch: v })}
            format={(v) => v.toFixed(1)}
          />
        </div>
        <p className="rset-hint">
          朗读会从本章开头开始，按句子依次播放。可在阅读设置中选择中文语音、调整语速和音调。切换章节时会自动停止。
        </p>
      </Sheet>

      <ReaderSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} palette={palette} />

    </div>
  )
}
