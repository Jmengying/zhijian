import { Check } from 'lucide-react'
import type { Book, Progress } from '../types'
import { globalPercent } from '../lib/stats'
import { Cover, ProgressBar } from './ui'

export function BookCard({
  book,
  progress,
  selected,
  selectionMode,
  onOpen,
  onSelect,
}: {
  book: Book
  progress?: Progress
  selected: boolean
  selectionMode: boolean
  onOpen: () => void
  onSelect: () => void
}) {
  const pct = globalPercent(progress, book.chapters.length)
  return (
    <div
      className={`book-card ${selected ? 'selected' : ''}`}
      onClick={() => (selectionMode ? onSelect() : onOpen())}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && (selectionMode ? onSelect() : onOpen())}
    >
      <Cover src={book.cover} title={book.title}>
        <span className="badge-format">{book.format}</span>
        {selectionMode && (
          <span className={`select-dot ${selected ? 'on' : ''}`}>{selected && <Check size={13} strokeWidth={3} />}</span>
        )}
      </Cover>
      <div className="book-title">{book.title}</div>
      <div className="book-author">{book.author}</div>
      <div className="book-progress">
        <ProgressBar value={pct} thin />
        <span className="book-pct">{pct > 0 ? `${pct}%` : '未读'}</span>
      </div>
    </div>
  )
}

export function BookRow({
  book,
  progress,
  selected,
  selectionMode,
  onOpen,
  onSelect,
}: {
  book: Book
  progress?: Progress
  selected: boolean
  selectionMode: boolean
  onOpen: () => void
  onSelect: () => void
}) {
  const pct = globalPercent(progress, book.chapters.length)
  const chapter = progress ? book.chapters[progress.chapterIndex]?.title : ''
  return (
    <div
      className={`book-row ${selected ? 'selected' : ''}`}
      onClick={() => (selectionMode ? onSelect() : onOpen())}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && (selectionMode ? onSelect() : onOpen())}
    >
      <Cover src={book.cover} title={book.title} />
      <div className="book-row-info">
        <div className="book-row-title">{book.title}</div>
        <div className="book-row-sub">
          <span>{book.author}</span>
          <span style={{ color: 'var(--text3)' }}>{book.format}</span>
          {chapter && <span style={{ color: 'var(--text3)' }}>{chapter}</span>}
        </div>
      </div>
      <div className="book-row-progress">
        <ProgressBar value={pct} thin />
        <span>{pct > 0 ? `${pct}%` : '未读'}</span>
      </div>
      {selectionMode && (
        <span className={`select-dot ${selected ? 'on' : ''}`} style={{ position: 'static' }}>
          {selected && <Check size={13} strokeWidth={3} />}
        </span>
      )}
    </div>
  )
}
