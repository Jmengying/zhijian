import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AppSettings, Book, Bookmark, BookSource, DayStat, Group, Progress, Profile, ReaderSettings, ShelfType } from '../types'
import { buildDemoBooks, buildDemoStats, DEMO_GROUPS, DEMO_PROGRESS } from '../lib/demo'
import { deleteBooks as dbDelete, getMeta, loadBooks, putBook, putBooks, setMeta } from '../lib/db'
import { dateKey } from '../lib/stats'

const DEMO_SOURCE: BookSource = {
  id: 'demo-online-source',
  bookSourceName: '纸间示例源',
  bookSourceUrl: '',
  bookSourceGroup: '内置',
  bookSourceComment: '本地演示源，使用 JSON API 规则，可离线搜索与阅读，用于体验书源引擎。',
  enabled: true,
  builtin: true,
  ruleSearch: {
    searchUrl: '/demo-source/search.json?q={{key}}',
    bookList: '$.books[*]',
    name: '$.title',
    author: '$.author',
    coverUrl: '$.cover',
    bookUrl: '$.url',
    intro: '$.intro',
    kind: '$.kind',
    lastChapter: '$.lastChapter',
  },
  ruleToc: { chapterList: '$.chapters[*]', chapterName: '$.title', chapterUrl: '$.url' },
  ruleContent: { content: '$.content' },
}

export const DEFAULT_READER: ReaderSettings = {
  fontSize: 19,
  lineHeight: 1.85,
  fontFamily: 'serif',
  fontWeight: 400,
  paragraphSpacing: 14,
  indent: 2,
  letterSpacing: 0.2,
  margin: 28,
  align: 'justify',
  theme: 'paper',
  bgColor: '#F6F0E2',
  bgImage: null,
  brightness: 1,
  mode: 'page',
  transition: 'slide',
  animSpeed: 300,
  tapZone: 'three',
  keepAwake: true,
  autoHide: 4,
  showFooter: true,
  comicFit: 'width',
  ttsRate: 1,
  ttsPitch: 1,
  ttsVoice: '',
  dailyGoal: 30,
}

const DEFAULT_APP: AppSettings = {
  themeMode: 'light',
  accent: 'ink',
  view: 'grid',
  sort: 'recent',
  proxyUrl: isNativeRuntime() ? '' : '/__fetch?url=',
  libraryShelf: 'novel',
  onboardingDone: true,
}

const DEFAULT_PROFILE: Profile = {
  name: '纸间读者',
  signature: '在字里行间，慢慢生活。',
  avatar: null,
}

interface State {
  books: Book[]
  groups: Group[]
  progress: Record<string, Progress>
  bookmarks: Bookmark[]
  stats: Record<string, DayStat>
  sources: BookSource[]
  reader: ReaderSettings
  app: AppSettings
  profile: Profile
  initialized: boolean
  init: () => Promise<void>
  addBooks: (books: Book[]) => void
  updateBook: (id: string, patch: Partial<Book>) => void
  cacheChapter: (bookId: string, index: number, content: string) => void
  removeBooks: (ids: string[]) => void
  setProgress: (bookId: string, chapterIndex: number, chapterPercent: number, pageIndex?: number) => void
  addBookmark: (b: Bookmark) => void
  updateBookmark: (id: string, patch: Partial<Bookmark>) => void
  removeBookmark: (id: string) => void
  addGroup: (name: string, type: ShelfType) => Group
  renameGroup: (id: string, name: string) => void
  deleteGroup: (id: string) => void
  moveBooks: (ids: string[], groupId: string | null) => void
  addTime: (bookId: string, seconds: number) => void
  addSource: (source: BookSource) => boolean
  importSources: (sources: BookSource[]) => number
  toggleSource: (id: string) => void
  setAllSourcesEnabled: (enabled: boolean) => void
  removeSource: (id: string) => void
  setReader: (patch: Partial<ReaderSettings>) => void
  resetReader: () => void
  setApp: (patch: Partial<AppSettings>) => void
  setProfile: (patch: Partial<Profile>) => void
  clearLibrary: () => void
  restoreDemo: () => void
  exportData: () => string
}

let initPromise: Promise<void> | null = null
const saveTimers = new Map<string, number>()

function persistSources(list: BookSource[]) {
  setMeta('sources', list)
}

function scheduleSave(book: Book) {
  const old = saveTimers.get(book.id)
  if (old) window.clearTimeout(old)
  saveTimers.set(
    book.id,
    window.setTimeout(() => {
      putBook(book)
      saveTimers.delete(book.id)
    }, 700),
  )
}

/** 原生 App（Capacitor）内没有本地代理服务，直接走原生 HTTP */
function isNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false
  const cap = (window as any).Capacitor
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform())
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      books: [],
      groups: [],
      progress: {},
      bookmarks: [],
      stats: {},
      sources: [DEMO_SOURCE],
      reader: DEFAULT_READER,
      app: DEFAULT_APP,
      profile: DEFAULT_PROFILE,
      initialized: false,

      init: async () => {
        if (initPromise) return initPromise
        initPromise = (async () => {
          const books = await loadBooks()
          const savedSources = await getMeta<BookSource[]>('sources')
          if (Array.isArray(savedSources) && savedSources.length) {
            set({ sources: savedSources })
          } else {
            await setMeta('sources', get().sources)
          }
          // 默认书架为空，示例书籍只在用户点击「载入示例」时写入
          // 兼容旧版本：自动写入的演示书架在升级后清理一次，避免残留测试数据
          let nextBooks = books
          if (localStorage.getItem('zhijian-seeded-v1')) {
            const demoIds = new Set(buildDemoBooks().map((b) => b.id))
            const kept = books.filter((b) => !demoIds.has(b.id))
            if (kept.length !== books.length) {
              await dbDelete(books.filter((b) => demoIds.has(b.id)).map((b) => b.id))
              nextBooks = kept
              if (!kept.length) {
                set({ books: [], progress: {}, bookmarks: [], stats: {}, groups: [] })
              }
            }
            localStorage.removeItem('zhijian-seeded-v1')
            if (kept.length) set({ books: kept })
          }
          set({ books: nextBooks, initialized: true })
        })()
        return initPromise
      },

      addBooks: (incoming) => {
        const existing = get().books
        const titles = new Set(existing.map((b) => `${b.title}·${b.author}`))
        const unique = incoming.filter((b) => !titles.has(`${b.title}·${b.author}`))
        if (!unique.length) return
        set({ books: [...unique, ...existing] })
        putBooks(unique)
      },

      updateBook: (id, patch) => {
        set((s) => ({
          books: s.books.map((b) => {
            if (b.id !== id) return b
            const next = { ...b, ...patch, updatedAt: Date.now() }
            scheduleSave(next)
            return next
          }),
        }))
      },

      cacheChapter: (bookId, index, content) => {
        set((s) => ({
          books: s.books.map((b) => {
            if (b.id !== bookId) return b
            const chapters = b.chapters.map((c, i) => (i === index ? { ...c, content, loaded: true } : c))
            const next = { ...b, chapters }
            putBook(next)
            return next
          }),
        }))
      },

      removeBooks: (ids) => {
        set((s) => {
          const progress = { ...s.progress }
          ids.forEach((id) => delete progress[id])
          return {
            books: s.books.filter((b) => !ids.includes(b.id)),
            progress,
            bookmarks: s.bookmarks.filter((b) => !ids.includes(b.bookId)),
          }
        })
        dbDelete(ids)
      },

      setProgress: (bookId, chapterIndex, chapterPercent, pageIndex) => {
        const p: Progress = {
          bookId,
          chapterIndex,
          chapterPercent: Math.max(0, Math.min(1, chapterPercent)),
          pageIndex,
          updatedAt: Date.now(),
        }
        set((s) => ({
          progress: { ...s.progress, [bookId]: p },
          books: s.books.map((b) => {
            if (b.id !== bookId) return b
            const next = { ...b, lastReadAt: p.updatedAt }
            scheduleSave(next)
            return next
          }),
        }))
      },

      addBookmark: (b) => set((s) => ({ bookmarks: [b, ...s.bookmarks] })),
      updateBookmark: (id, patch) =>
        set((s) => ({ bookmarks: s.bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
      removeBookmark: (id) => set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== id) })),

      addGroup: (name, type) => {
        const g: Group = { id: `g-${Date.now().toString(36)}`, name, type }
        set((s) => ({ groups: [...s.groups, g] }))
        return g
      },

      renameGroup: (id, name) => set((s) => ({ groups: s.groups.map((g) => (g.id === id ? { ...g, name } : g)) })),

      deleteGroup: (id) => {
        set((s) => ({
          groups: s.groups.filter((g) => g.id !== id),
          books: s.books.map((b) => {
            if (b.groupId !== id) return b
            const next = { ...b, groupId: null }
            putBook(next)
            return next
          }),
        }))
      },

      moveBooks: (ids, groupId) => {
        set((s) => ({
          books: s.books.map((b) => {
            if (!ids.includes(b.id)) return b
            const next = { ...b, groupId }
            putBook(next)
            return next
          }),
        }))
      },

      addTime: (bookId, seconds) => {
        const key = dateKey()
        set((s) => {
          const day = s.stats[key] || { date: key, seconds: 0, books: {} }
          return {
            stats: {
              ...s.stats,
              [key]: {
                ...day,
                seconds: day.seconds + seconds,
                books: { ...day.books, [bookId]: (day.books[bookId] || 0) + seconds },
              },
            },
          }
        })
      },

      addSource: (source) => {
        const exists = get().sources.some(
          (s) => s.id === source.id || (s.bookSourceName === source.bookSourceName && s.bookSourceUrl === source.bookSourceUrl),
        )
        if (exists) return false
        const next = [source, ...get().sources]
        set({ sources: next })
        persistSources(next)
        return true
      },

      importSources: (incoming) => {
        const cur = get().sources
        const keys = new Set(cur.map((s) => `${s.bookSourceName}|${s.bookSourceUrl}`))
        const unique = incoming.filter((s) => {
          const k = `${s.bookSourceName}|${s.bookSourceUrl}`
          if (keys.has(k)) return false
          keys.add(k)
          return true
        })
        // 社区书源包动辄数百个，批量导入时默认停用，避免一次搜索发起上百个请求
        const prepared = unique.length > 30 ? unique.map((s) => ({ ...s, enabled: false })) : unique
        const next = [...prepared, ...cur]
        set({ sources: next })
        persistSources(next)
        return unique.length
      },

      toggleSource: (id) => {
        const next = get().sources.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x))
        set({ sources: next })
        persistSources(next)
      },
      setAllSourcesEnabled: (enabled) => {
        const next = get().sources.map((x) => (x.builtin ? { ...x, enabled: true } : { ...x, enabled }))
        set({ sources: next })
        persistSources(next)
      },
      removeSource: (id) => {
        const next = get().sources.filter((x) => x.id !== id)
        set({ sources: next })
        persistSources(next)
      },

      setReader: (patch) => set((s) => ({ reader: { ...s.reader, ...patch } })),
      resetReader: () => set({ reader: DEFAULT_READER }),
      setApp: (patch) => set((s) => ({ app: { ...s.app, ...patch } })),
      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

      clearLibrary: () => {
        const ids = get().books.map((b) => b.id)
        set({ books: [], progress: {}, bookmarks: [], stats: {} })
        dbDelete(ids)
      },

      restoreDemo: () => {
        const demo = buildDemoBooks()
        const prog: Record<string, Progress> = {}
        DEMO_PROGRESS.forEach((p) => (prog[p.bookId] = p))
        set((s) => ({
          books: demo,
          progress: { ...prog, ...s.progress },
          groups: s.groups.length ? s.groups : DEMO_GROUPS,
          stats: Object.keys(s.stats).length ? s.stats : buildDemoStats(),
        }))
        putBooks(demo)
      },

      exportData: () => {
        const s = get()
        return JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            profile: s.profile,
            reader: s.reader,
            app: s.app,
            progress: s.progress,
            bookmarks: s.bookmarks,
            stats: s.stats,
            groups: s.groups,
            sources: s.sources,
          },
          null,
          2,
        )
      },
    }),
    {
      name: 'zhijian-store-v1',
      partialize: (s) => ({
        groups: s.groups,
        progress: s.progress,
        bookmarks: s.bookmarks,
        stats: s.stats,
        reader: s.reader,
        app: s.app,
        profile: s.profile,
      }),
      merge: (persisted: any, current) => {
        const p = persisted || {}
        return {
          ...current,
          ...p,
          reader: { ...DEFAULT_READER, ...(p.reader || {}) },
          app: { ...DEFAULT_APP, ...(p.app || {}) },
          profile: { ...DEFAULT_PROFILE, ...(p.profile || {}) },
        }
      },
    },
  ),
)
