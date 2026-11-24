import { useState } from 'react'
import { BookOpen, FolderPlus, Play, RotateCcw, Trash2, Cloud, Check } from 'lucide-react'
import { Sheet, Confirm, ProgressBar } from './ui'
import { useUI } from '../store/useUI'
import { useStore } from '../store/useStore'
import { globalPercent } from '../lib/stats'

export default function BookDetail() {
  const detailId = useUI((s) => s.detailId)
  const closeDetail = useUI((s) => s.closeDetail)
  const openReader = useUI((s) => s.openReader)
  const toast = useUI((s) => s.toast)
  const books = useStore((s) => s.books)
  const groups = useStore((s) => s.groups)
  const progress = useStore((s) => s.progress)
  const bookmarks = useStore((s) => s.bookmarks)
  const moveBooks = useStore((s) => s.moveBooks)
  const removeBooks = useStore((s) => s.removeBooks)
  const setProgress = useStore((s) => s.setProgress)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const book = books.find((b) => b.id === detailId)
  if (!book) return null
  const p = progress[book.id]
  const pct = globalPercent(p, book.chapters.length)
  const chapter = p ? book.chapters[p.chapterIndex] : book.chapters[0]
  const bookGroups = groups.filter((g) => g.type === book.type)
  const groupName = bookGroups.find((g) => g.id === book.groupId)?.name || '未分组'
  const bmCount = bookmarks.filter((b) => b.bookId === book.id).length
  const pages = book.type === 'comic' ? book.chapters.reduce((n, c) => n + (c.pages?.length || 0), 0) : 0

  const start = (chapterIndex: number, percent = 0, pageIndex?: number) => {
    openReader(book.id, { chapter: chapterIndex, percent, page: pageIndex })
  }

  return (
    <>
      <Sheet
        open={!!book}
        onClose={closeDetail}
        wide
        title="书籍详情"
        subtitle={book.format + (book.sourceId ? ' · 来自在线书源' : ' · 本地文件')}
      >
        <div className="detail-hero">
          <div className="detail-cover">
            <img src={book.cover} alt={book.title} />
          </div>
          <div className="detail-info">
            <h2 className="detail-title">{book.title}</h2>
            <div className="detail-author">{book.author}</div>
            <div className="detail-tags">
              <span className="tag accent">{book.type === 'novel' ? '小说' : '漫画'}</span>
              <span className="tag">{groupName}</span>
              {book.tags?.map((t) => (
                <span className="tag" key={t}>
                  {t}
                </span>
              ))}
            </div>
            <p className="detail-desc">{book.description || '这本书还没有简介。'}</p>
            <div className="detail-stats">
              <div className="detail-stat">
                <b>{book.chapters.length}</b>
                <span>{book.type === 'comic' ? '话' : '章'}</span>
              </div>
              <div className="detail-stat">
                <b>
                  {pages
                    ? pages
                    : book.wordCount
                      ? book.wordCount >= 1000
                        ? `${(book.wordCount / 1000).toFixed(1)}k`
                        : book.wordCount
                      : '—'}
                </b>
                <span>{pages ? '页' : '字数'}</span>
              </div>
              <div className="detail-stat">
                <b>{bmCount}</b>
                <span>书签</span>
              </div>
              <div className="detail-stat">
                <b>{pct}%</b>
                <span>已读</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text3)', marginBottom: 7 }}>
            <span>{chapter?.title || '尚未开始'}</span>
            <span>{pct}%</span>
          </div>
          <ProgressBar value={pct} />
        </div>

        <div className="detail-actions">
          <button
            className="btn primary"
            style={{ minWidth: 148 }}
            onClick={() => (p ? start(p.chapterIndex, p.chapterPercent, p.pageIndex) : start(0, 0, 0))}
          >
            {pct > 0 ? <Play size={15} /> : <BookOpen size={15} />}
            {pct > 0 ? '继续阅读' : '开始阅读'}
          </button>
          {pct > 0 && (
            <button
              className="btn ghost"
              onClick={() => {
                setProgress(book.id, 0, 0, 0)
                start(0, 0, 0)
                toast('已从头开始')
              }}
            >
              <RotateCcw size={14} /> 从头开始
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            <FolderPlus size={14} color="var(--text2)" />
            <select
              className="text-input"
              style={{ width: 132, height: 34, padding: '0 9px', fontSize: 12 }}
              value={book.groupId || ''}
              onChange={(e) => {
                moveBooks([book.id], e.target.value || null)
                toast('书箱已更新')
              }}
            >
              <option value="">未分组</option>
              {bookGroups.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <button
            className="icon-btn"
            style={{ color: 'var(--danger)' }}
            aria-label="删除书籍"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 size={17} />
          </button>
        </div>

        <div className="section-head" style={{ marginTop: 4 }}>
          <h2>{book.type === 'comic' ? '话目' : '目录'}</h2>
          <span style={{ fontSize: 10.5, color: 'var(--text3)' }}>点击章节直接开始阅读</span>
        </div>
        <div className="chapter-list">
          {book.chapters.map((c, i) => {
            const isCurrent = p?.chapterIndex === i
            return (
              <button
                key={i}
                className={`chapter-row ${isCurrent ? 'on' : ''}`}
                onClick={() => start(i, 0, 0)}
                title={c.content?.slice(0, 80)}
              >
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="name">{c.title}</span>
                {isCurrent && <Check size={13} />}
                {!c.loaded && c.url && <Cloud size={12} color="var(--text3)" />}
                {book.type === 'comic' && c.pages && (
                  <span style={{ fontSize: 10, color: 'var(--text3)' }}>{c.pages.length} 页</span>
                )}
              </button>
            )
          })}
        </div>
      </Sheet>

      <Confirm
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          removeBooks([book.id])
          closeDetail()
          toast(`已删除《${book.title}》`)
        }}
        title="删除这本书？"
        text="书籍文件、阅读进度与书签将一并从本机移除，此操作不可撤销。"
      />
    </>
  )
}
