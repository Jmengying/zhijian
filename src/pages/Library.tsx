import { useMemo, useState } from 'react'
import {
  ArrowUpDown,
  Check,
  CheckSquare,
  FolderPlus,
  LayoutGrid,
  List as ListIcon,
  Plus,
  Search,
  Trash2,
  Pencil,
  Settings2,
  Upload,
  BookOpen,
  CheckCheck,
  X,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Segmented, IconButton, Sheet, Confirm, EmptyState } from '../components/ui'
import { BookCard, BookRow } from '../components/BookCard'
import { globalPercent } from '../lib/stats'
import type { ShelfType } from '../types'

export default function Library() {
  const books = useStore((s) => s.books)
  const progress = useStore((s) => s.progress)
  const groups = useStore((s) => s.groups)
  const app = useStore((s) => s.app)
  const setApp = useStore((s) => s.setApp)
  const addGroup = useStore((s) => s.addGroup)
  const renameGroup = useStore((s) => s.renameGroup)
  const deleteGroup = useStore((s) => s.deleteGroup)
  const moveBooks = useStore((s) => s.moveBooks)
  const removeBooks = useStore((s) => s.removeBooks)
  const setImportOpen = useUI((s) => s.setImportOpen)
  const openDetail = useUI((s) => s.openDetail)
  const openReader = useUI((s) => s.openReader)
  const toast = useUI((s) => s.toast)

  const shelf = app.libraryShelf
  const [groupFilter, setGroupFilter] = useState<string>('all')
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectionMode, setSelectionMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [sortOpen, setSortOpen] = useState(false)
  const [groupSheet, setGroupSheet] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [newGroupOpen, setNewGroupOpen] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [manageOpen, setManageOpen] = useState(false)
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [deletingGroup, setDeletingGroup] = useState<string | null>(null)

  const shelfGroups = useMemo(() => groups.filter((g) => g.type === shelf), [groups, shelf])
  const shelfBooks = useMemo(() => books.filter((b) => b.type === shelf), [books, shelf])
  const readingCount = shelfBooks.filter((b) => {
    const p = globalPercent(progress[b.id], b.chapters.length)
    return p > 0 && p < 100
  }).length

  const filtered = useMemo(() => {
    let list = shelfBooks
    if (groupFilter === 'none') list = list.filter((b) => !b.groupId)
    else if (groupFilter !== 'all') list = list.filter((b) => b.groupId === groupFilter)
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter((b) => `${b.title}${b.author}`.toLowerCase().includes(q))
    }
    return [...list].sort((a, b) => {
      if (app.sort === 'title') return a.title.localeCompare(b.title, 'zh-CN')
      if (app.sort === 'added') return b.createdAt - a.createdAt
      return (b.lastReadAt || b.updatedAt) - (a.lastReadAt || a.updatedAt)
    })
  }, [shelfBooks, groupFilter, query, app.sort])

  const hero = useMemo(
    () =>
      [...shelfBooks]
        .filter((b) => progress[b.id])
        .sort((a, b) => (progress[b.id]?.updatedAt || 0) - (progress[a.id]?.updatedAt || 0))[0] || shelfBooks[0],
    [shelfBooks, progress],
  )

  const heroPct = hero ? globalPercent(progress[hero.id], hero.chapters.length) : 0
  const heroChapter = hero && progress[hero.id] ? hero.chapters[progress[hero.id].chapterIndex]?.title : hero?.chapters[0]?.title

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const enterSelection = () => {
    setSelectionMode(true)
    setSelected(new Set())
  }

  const leaveSelection = () => {
    setSelectionMode(false)
    setSelected(new Set())
  }

  const changeShelf = (v: ShelfType) => {
    setApp({ libraryShelf: v })
    setGroupFilter('all')
    leaveSelection()
  }

  const handleAddGroup = () => {
    const name = newGroupName.trim()
    if (!name) {
      toast('请先输入书箱名称')
      return
    }
    const g = addGroup(name, shelf)
    setNewGroupName('')
    setNewGroupOpen(false)
    setGroupFilter(g.id)
    toast(`已创建书箱「${name}」`)
  }

  const handleRename = () => {
    const name = editing?.name.trim()
    if (!editing) return
    if (!name) {
      toast('请先输入书箱名称')
      return
    }
    renameGroup(editing.id, name)
    setEditing(null)
    toast(`已改名为「${name}」`)
  }

  const handleDeleteGroup = () => {
    if (!deletingGroup) return
    const name = groups.find((g) => g.id === deletingGroup)?.name
    deleteGroup(deletingGroup)
    if (groupFilter === deletingGroup) setGroupFilter('all')
    setDeletingGroup(null)
    toast(name ? `已删除书箱「${name}」` : '已删除书箱')
  }

  const continueReading = () => {
    if (!hero) return
    const p = progress[hero.id]
    openReader(hero.id, p ? { chapter: p.chapterIndex, percent: p.chapterPercent, page: p.pageIndex } : undefined)
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>书架</h1>
          <p>
            {books.filter((b) => b.type === 'novel').length} 本小说 · {books.filter((b) => b.type === 'comic').length} 本漫画
            {readingCount > 0 ? ` · ${readingCount} 本正在读` : ''}
          </p>
        </div>
        <div className="head-actions">
          {selectionMode ? (
            <button className="btn ghost" onClick={leaveSelection}>
              完成
            </button>
          ) : (
            <>
              <IconButton label="搜索本地书籍" onClick={() => setSearchOpen((v) => !v)} active={searchOpen}>
                <Search size={18} />
              </IconButton>
              <button className="btn primary" onClick={() => setImportOpen(true)}>
                <Plus size={16} />
                <span className="label-optional">导入</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="library-top">
        <Segmented
          value={shelf}
          onChange={changeShelf}
          options={[
            { value: 'novel', label: `小说 ${books.filter((b) => b.type === 'novel').length}` },
            { value: 'comic', label: `漫画 ${books.filter((b) => b.type === 'comic').length}` },
          ]}
        />
        <div className="library-tools">
          <IconButton label="切换视图" onClick={() => setApp({ view: app.view === 'grid' ? 'list' : 'grid' })}>
            {app.view === 'grid' ? <ListIcon size={18} /> : <LayoutGrid size={18} />}
          </IconButton>
          <IconButton label="排序" onClick={() => setSortOpen(true)}>
            <ArrowUpDown size={17} />
          </IconButton>
          <IconButton label="批量管理" onClick={enterSelection} active={selectionMode}>
            <CheckSquare size={17} />
          </IconButton>
        </div>
      </div>

      {searchOpen && (
        <div className="search-row">
          <Search size={16} />
          <input autoFocus placeholder="搜索书名或作者" value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && (
            <button onClick={() => setQuery('')} aria-label="清空">
              <X size={14} />
            </button>
          )}
        </div>
      )}

      <div className="chips">
        <button className={`chip ${groupFilter === 'all' ? 'on' : ''}`} onClick={() => setGroupFilter('all')}>
          全部 <span className="count">{shelfBooks.length}</span>
        </button>
        {shelfGroups.map((g) => (
          <button key={g.id} className={`chip ${groupFilter === g.id ? 'on' : ''}`} onClick={() => setGroupFilter(g.id)}>
            {g.name}
            <span className="count">{shelfBooks.filter((b) => b.groupId === g.id).length}</span>
          </button>
        ))}
        <button className={`chip ${groupFilter === 'none' ? 'on' : ''}`} onClick={() => setGroupFilter('none')}>
          未分组
        </button>
        <button className="chip add" onClick={() => setNewGroupOpen(true)}>
          <FolderPlus size={13} /> 新建书箱
        </button>
        {shelfGroups.length > 0 && (
          <button className="chip" onClick={() => setManageOpen(true)}>
            <Settings2 size={13} /> 管理书箱
          </button>
        )}
      </div>

      {!selectionMode && !query && hero && groupFilter === 'all' && (
        <div className="hero-card">
          <div className="hero-ambient" />
          <div className="hero-cover" onClick={() => openDetail(hero.id)}>
            <img src={hero.cover} alt={hero.title} />
          </div>
          <div className="hero-info">
            <div className="eyebrow">{heroPct > 0 ? '继续阅读' : '开始阅读'}</div>
            <div className="hero-title" onClick={() => openDetail(hero.id)} style={{ cursor: 'pointer' }}>
              {hero.title}
            </div>
            <div className="hero-meta">
              <span>{hero.author}</span>
              <span style={{ color: 'var(--text3)' }}>·</span>
              <span>{heroChapter}</span>
              <span className="tag">{hero.type === 'novel' ? '小说' : '漫画'}</span>
            </div>
            <div className="hero-desc">{hero.description}</div>
            <div className="hero-progress">
              <div className="pbar">
                <span style={{ width: `${heroPct}%` }} />
              </div>
              <span>已读 {heroPct}%</span>
            </div>
            <div className="hero-actions">
              <button className="btn primary" onClick={continueReading}>
                <BookOpen size={15} />
                {heroPct > 0 ? '继续阅读' : '开始阅读'}
              </button>
              <button className="btn ghost" onClick={() => openDetail(hero.id)}>
                详情
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="section-head">
        <h2>
          {groupFilter === 'all' ? '全部藏书' : groupFilter === 'none' ? '未分组' : shelfGroups.find((g) => g.id === groupFilter)?.name}
          <span className="count">{filtered.length} 本</span>
        </h2>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} />}
          title={query ? '没有找到相关书籍' : '这一格书架还是空的'}
          text={query ? '换一个关键词试试。' : '导入 EPUB、TXT、PDF、CBZ 或 CBR 文件，开始你的本地阅读。'}
          action={
            !query && (
              <button className="btn primary" onClick={() => setImportOpen(true)}>
                <Upload size={15} /> 导入书籍
              </button>
            )
          }
        />
      ) : app.view === 'grid' ? (
        <div className="book-grid">
          {filtered.map((b) => (
            <BookCard
              key={b.id}
              book={b}
              progress={progress[b.id]}
              selected={selected.has(b.id)}
              selectionMode={selectionMode}
              onOpen={() => openDetail(b.id)}
              onSelect={() => toggleSelect(b.id)}
            />
          ))}
        </div>
      ) : (
        <div className="book-rows">
          {filtered.map((b) => (
            <BookRow
              key={b.id}
              book={b}
              progress={progress[b.id]}
              selected={selected.has(b.id)}
              selectionMode={selectionMode}
              onOpen={() => openDetail(b.id)}
              onSelect={() => toggleSelect(b.id)}
            />
          ))}
        </div>
      )}

      {selectionMode && (
        <div className="batch-bar">
          <span className="batch-count">
            已选 <span>{selected.size}</span>
          </span>
          <button
            className="btn small ghost"
            onClick={() =>
              setSelected(selected.size === filtered.length ? new Set() : new Set(filtered.map((b) => b.id)))
            }
          >
            <CheckCheck size={14} />
            {selected.size === filtered.length ? '取消全选' : '全选'}
          </button>
          <button className="btn small ghost" disabled={!selected.size} onClick={() => setGroupSheet(true)}>
            <FolderPlus size={14} />
            <span className="lbl">分组</span>
          </button>
          <button className="btn small ghost" disabled={!selected.size} onClick={() => setDeleteOpen(true)}>
            <Trash2 size={14} style={{ color: 'var(--danger)' }} />
            <span className="lbl">删除</span>
          </button>
          <IconButton label="取消" onClick={leaveSelection}>
            <X size={16} />
          </IconButton>
        </div>
      )}

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title="排序方式" subtitle="仅影响当前书架展示">
        {[
          { key: 'recent', label: '最近阅读', desc: '按最后一次打开的时间' },
          { key: 'added', label: '最近添加', desc: '按导入书架的时间' },
          { key: 'title', label: '书名', desc: '按拼音顺序排列' },
        ].map((s) => (
          <button
            key={s.key}
            className="set-row"
            onClick={() => {
              setApp({ sort: s.key as any })
              setSortOpen(false)
            }}
          >
            <div className="set-row-main">
              <div className="set-row-title">{s.label}</div>
              <div className="set-row-sub">{s.desc}</div>
            </div>
            {app.sort === s.key && <Check size={17} color="var(--accent)" />}
          </button>
        ))}
      </Sheet>

      <Sheet
        open={groupSheet}
        onClose={() => setGroupSheet(false)}
        title="移动到书箱"
        subtitle={`已选择 ${selected.size} 本书`}
        footer={
          <button
            className="btn primary"
            onClick={() => {
              moveBooks([...selected], null)
              setGroupSheet(false)
              leaveSelection()
              toast('已移动到未分组')
            }}
          >
            移到未分组
          </button>
        }
      >
        {shelfGroups.length === 0 ? (
          <p className="muted" style={{ fontSize: 12, textAlign: 'center', padding: '20px 0' }}>
            还没有书箱，先新建一个吧。
          </p>
        ) : (
          shelfGroups.map((g) => (
            <button
              key={g.id}
              className="set-row"
              onClick={() => {
                moveBooks([...selected], g.id)
                setGroupSheet(false)
                leaveSelection()
                toast(`已移动到「${g.name}」`)
              }}
            >
              <div className="set-row-icon">
                <FolderPlus size={15} />
              </div>
              <div className="set-row-main">
                <div className="set-row-title">{g.name}</div>
                <div className="set-row-sub">{shelfBooks.filter((b) => b.groupId === g.id).length} 本</div>
              </div>
            </button>
          ))
        )}
      </Sheet>

      <Sheet
        open={newGroupOpen}
        onClose={() => setNewGroupOpen(false)}
        title="新建书箱"
        subtitle={shelf === 'novel' ? '小说书架' : '漫画书架'}
        footer={
          <button className="btn primary" onClick={handleAddGroup}>
            创建
          </button>
        }
      >
        <div className="field">
          <label>书箱名称</label>
          <input
            className="text-input"
            autoFocus
            placeholder="例如：睡前读物、已完结"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddGroup()}
          />
        </div>
      </Sheet>

      <Sheet
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title="书箱管理"
        subtitle={`${shelf === 'novel' ? '小说' : '漫画'}书架 · 共 ${shelfGroups.length} 个书箱`}
      >
        {shelfGroups.length === 0 ? (
          <EmptyState
            icon={<FolderPlus size={22} />}
            title="还没有书箱"
            text="用书箱把书按主题、进度或心情分门别类。"
            action={
              <button
                className="btn primary"
                onClick={() => {
                  setManageOpen(false)
                  setNewGroupOpen(true)
                }}
              >
                <FolderPlus size={15} /> 新建书箱
              </button>
            }
          />
        ) : (
          <div className="group-list">
            {shelfGroups.map((g) => (
              <div className="group-row" key={g.id}>
                <div className="group-row-main">
                  <div className="group-row-name">{g.name}</div>
                  <div className="group-row-meta">
                    {shelfBooks.filter((b) => b.groupId === g.id).length} 本
                  </div>
                </div>
                <IconButton
                  label="重命名书箱"
                  onClick={() => {
                    setManageOpen(false)
                    setEditing({ id: g.id, name: g.name })
                  }}
                >
                  <Pencil size={15} />
                </IconButton>
                <IconButton
                  label="删除书箱"
                  onClick={() => {
                    setManageOpen(false)
                    setDeletingGroup(g.id)
                  }}
                >
                  <Trash2 size={15} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title="重命名书箱"
        subtitle="书架里的书不受影响"
        footer={
          <button className="btn primary" onClick={handleRename}>
            保存
          </button>
        }
      >
        <div className="field">
          <label>书箱名称</label>
          <input
            className="text-input"
            autoFocus
            placeholder="例如：睡前读物、已完结"
            value={editing?.name || ''}
            onChange={(e) => setEditing((v) => (v ? { ...v, name: e.target.value } : v))}
            onKeyDown={(e) => e.key === 'Enter' && handleRename()}
          />
        </div>
      </Sheet>

      <Confirm
        open={!!deletingGroup}
        onClose={() => setDeletingGroup(null)}
        onConfirm={handleDeleteGroup}
        title="删除这个书箱？"
        text="书箱里的书不会被删除，会移到「未分组」。"
        confirmText="删除"
      />

      <Confirm
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          removeBooks([...selected])
          leaveSelection()
          toast(`已删除 ${selected.size} 本书`)
        }}
        title={`删除 ${selected.size} 本书？`}
        text="书籍文件、阅读进度与相关书签将一并从本机移除，此操作不可撤销。"
      />
    </div>
  )
}
