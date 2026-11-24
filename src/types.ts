export type ShelfType = 'novel' | 'comic'
export type BookFormat =
  | 'EPUB'
  | 'TXT'
  | 'MOBI'
  | 'AZW3'
  | 'FB2'
  | 'HTML'
  | 'MD'
  | 'DOCX'
  | 'PDF'
  | 'CBZ'
  | 'CBR'
  | 'CB7'
  | 'CBT'
  | 'ZIP'
  | 'RAR'
  | '7Z'
  | '图片'
  | '在线'

export interface ChapterImage {
  id: string
  src: string
  alt?: string
}

export interface Chapter {
  title: string
  content?: string
  pages?: string[]
  images?: ChapterImage[]
  url?: string
  loaded?: boolean
}

export interface Book {
  id: string
  title: string
  author: string
  type: ShelfType
  format: BookFormat
  cover: string
  groupId: string | null
  description?: string
  chapters: Chapter[]
  createdAt: number
  updatedAt: number
  lastReadAt?: number
  sourceId?: string
  sourceBookUrl?: string
  wordCount?: number
  tags?: string[]
}

export interface Group {
  id: string
  name: string
  type: ShelfType
}

export interface Progress {
  bookId: string
  chapterIndex: number
  chapterPercent: number
  pageIndex?: number
  updatedAt: number
}

export interface Bookmark {
  id: string
  bookId: string
  chapterIndex: number
  chapterPercent: number
  text: string
  note?: string
  color: string
  createdAt: number
}

export type ReaderTheme = 'paper' | 'eye' | 'night' | 'black' | 'custom'
export type PageMode = 'page' | 'scroll'
export type PageTransition = 'slide' | 'fade' | 'none'
export type TapZone = 'three' | 'two' | 'right' | 'off'
export type Align = 'justify' | 'left' | 'center'

export interface ReaderSettings {
  fontSize: number
  lineHeight: number
  fontFamily: string
  fontWeight: number
  paragraphSpacing: number
  indent: number
  letterSpacing: number
  margin: number
  align: Align
  theme: ReaderTheme
  bgColor: string
  bgImage: string | null
  brightness: number
  mode: PageMode
  transition: PageTransition
  animSpeed: number
  tapZone: TapZone
  keepAwake: boolean
  autoHide: number
  showFooter: boolean
  comicFit: 'width' | 'height' | 'original'
  ttsRate: number
  ttsPitch: number
  ttsVoice: string
  dailyGoal: number
}

export type ThemeMode = 'light' | 'dark' | 'system'
export type AccentKey =
  | 'ink'
  | 'ocean'
  | 'forest'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'teal'
  | 'graphite'

export interface Profile {
  name: string
  signature: string
  avatar: string | null
}

export interface DayStat {
  date: string
  seconds: number
  books: Record<string, number>
}

export interface SourceRuleSet {
  bookList?: string
  name?: string
  author?: string
  coverUrl?: string
  bookUrl?: string
  intro?: string
  kind?: string
  lastChapter?: string
  wordCount?: string
}

export interface TocRules {
  chapterList?: string
  chapterName?: string
  chapterUrl?: string
  nextTocUrl?: string
  isVip?: string
}

export interface ContentRules {
  content?: string
  nextContentUrl?: string
  replaceRegex?: string
}

export interface BookSource {
  id: string
  bookSourceName: string
  bookSourceUrl: string
  bookSourceGroup?: string
  bookSourceComment?: string
  enabled: boolean
  builtin?: boolean
  ruleSearch: SourceRuleSet & { checkKeyWord?: string; searchUrl?: string }
  searchUrl?: string
  header?: string
  ruleToc: TocRules
  ruleContent: ContentRules
  ruleBookInfo?: SourceRuleSet
}

export interface SearchResult {
  sourceId: string
  sourceName: string
  name: string
  author: string
  coverUrl?: string
  intro?: string
  kind?: string
  lastChapter?: string
  bookUrl: string
  wordCount?: string
}

export interface AppSettings {
  themeMode: ThemeMode
  accent: AccentKey
  view: 'grid' | 'list'
  sort: 'recent' | 'added' | 'title'
  proxyUrl: string
  libraryShelf: ShelfType
  onboardingDone: boolean
}
