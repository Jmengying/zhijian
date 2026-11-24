import { useRef, useState } from 'react'
import { AlertCircle, Check, FileArchive, FileText, FolderOpen, Loader2, Upload, Compass } from 'lucide-react'
import { Sheet } from './ui'
import { useUI } from '../store/useUI'
import { useStore } from '../store/useStore'
import { importLocalFile, importLocalFiles, isImageName, SUPPORTED_EXT } from '../lib/importers'

interface QueueItem {
  id: string
  name: string
  status: 'wait' | 'working' | 'done' | 'error'
  error?: string
  type?: string
}

export default function ImportSheet() {
  const open = useUI((s) => s.importOpen)
  const setOpen = useUI((s) => s.setImportOpen)
  const toast = useUI((s) => s.toast)
  const setPage = useUI((s) => s.setPage)
  const addBooks = useStore((s) => s.addBooks)
  const setApp = useStore((s) => s.setApp)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)

  const supported = (name: string) => SUPPORTED_EXT.some((ext) => name.toLowerCase().endsWith(ext))

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => supported(f.name))
    if (!list.length) {
      toast('未找到受支持的文件', 'error')
      return
    }
    const items: QueueItem[] = list.map((f) => ({
      id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 6)}`,
      name: f.name,
      status: 'wait',
    }))
    setQueue((q) => [...items, ...q])
    setBusy(true)
    let ok = 0
    let lastType: 'novel' | 'comic' = 'novel'
    const hasImages = list.some((f) => isImageName(f.name))
    if (hasImages) {
      setQueue((q) => q.map((x) => (items.some((i) => i.id === x.id) ? { ...x, status: 'working' } : x)))
      try {
        const newBooks = await importLocalFiles(list)
        addBooks(newBooks)
        ok = newBooks.length
        lastType = newBooks.some((b) => b.type === 'comic') ? 'comic' : 'novel'
        const formats = [...new Set(newBooks.map((b) => b.format))].join(' / ')
        setQueue((q) =>
          q.map((x) => (items.some((i) => i.id === x.id) ? { ...x, status: 'done', type: formats || '图片' } : x)),
        )
      } catch (e: any) {
        setQueue((q) =>
          q.map((x) =>
            items.some((i) => i.id === x.id) ? { ...x, status: 'error', error: e?.message || '解析失败' } : x,
          ),
        )
      }
    } else {
      for (let i = 0; i < list.length; i++) {
        const file = list[i]
        const item = items[i]
        setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, status: 'working' } : x)))
        try {
          const book = await importLocalFile(file)
          addBooks([book])
          lastType = book.type
          ok++
          setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, status: 'done', type: book.format } : x)))
        } catch (e: any) {
          setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, status: 'error', error: e?.message || '解析失败' } : x)))
        }
      }
    }
    setBusy(false)
    if (ok) {
      setApp({ libraryShelf: lastType, view: 'grid' })
      setPage('library')
      toast(`已导入 ${ok} 本书，保存在本机`)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="导入到书架"
      subtitle="文件只在本机解析，不会上传"
      footer={
        <>
          <button className="btn ghost" onClick={() => setOpen(false)}>
            关闭
          </button>
          <button
            className="btn primary"
            onClick={() => {
              setOpen(false)
              setPage('discover')
            }}
          >
            <Compass size={15} /> 从书源添加
          </button>
        </>
      }
    >
      <div
        className={`drop-zone ${drag ? 'drag' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          handleFiles(e.dataTransfer.files)
        }}
      >
        <div className="big-icon">
          <Upload size={22} />
        </div>
        <h4>拖入文件、图片或整个文件夹</h4>
        <p>自动提取封面、目录与章节，支持一次导入多本</p>
        <div className="format-tags">
          {['EPUB', 'TXT', 'MOBI', 'AZW3', 'FB2', 'HTML', 'MD', 'DOCX', 'PDF', 'CBZ', 'CBR', 'CB7', 'CBT', 'ZIP', 'RAR', '7Z', 'JPG/PNG'].map((f) => (
            <span className="tag" key={f}>
              {f}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => folderRef.current?.click()}>
          <FolderOpen size={15} /> 选择文件夹
        </button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => inputRef.current?.click()}>
          <FileArchive size={15} /> 选择文件
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".epub,.txt,.mobi,.azw,.azw3,.fb2,.html,.htm,.xhtml,.md,.markdown,.docx,.pdf,.cbz,.cbr,.cb7,.cbt,.zip,.rar,.7z,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif"
        hidden
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={folderRef}
        type="file"
        multiple
        // @ts-expect-error non-standard directory picker
        webkitdirectory="true"
        hidden
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {busy && (
        <div className="note-box" style={{ marginTop: 16 }}>
          <Loader2 size={14} className="spin" />
          <span>正在解析文件并生成本地缓存，较大的 PDF / CBR 可能需要一点时间。</span>
        </div>
      )}

      {queue.length > 0 && (
        <div className="import-queue">
          {queue.map((q) => (
            <div className="import-item" key={q.id}>
              {q.status === 'done' ? (
                <Check size={14} color="#2E8B6D" />
              ) : q.status === 'error' ? (
                <AlertCircle size={14} color="var(--danger)" />
              ) : q.status === 'working' ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <FileText size={14} color="var(--text2)" />
              )}
              <span className="name">{q.name}</span>
              {q.type && <span className="tag">{q.type}</span>}
              <span className={`status ${q.status === 'done' ? 'ok' : q.status === 'error' ? 'err' : ''}`}>
                {q.status === 'done' ? '已导入' : q.status === 'error' ? q.error : q.status === 'working' ? '解析中' : '等待'}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="discover-note">
        <FileText size={13} style={{ flex: '0 0 auto', marginTop: 1 }} />
        小说支持 EPUB / TXT / MOBI / AZW3 / FB2 / HTML / Markdown / DOCX；漫画支持 PDF / CBZ / CBR / CB7 / CBT / ZIP / RAR / 7Z，以及直接选择图片或文件夹自动合成为漫画。TXT 与网页自动识别 UTF-8 / GBK / GB18030；压缩包自动按文件夹分话。所有文件只在本机解析，封面、进度和缓存存入 IndexedDB。
      </p>
    </Sheet>
  )
}
