import type { Book } from '../types'

const DB_NAME = 'zhijian-reader'
const STORE = 'books'
const META = 'meta'

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const req = fn(t.objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

export async function loadBooks(): Promise<Book[]> {
  try {
    const all = await tx<Book[]>('readonly', (s) => s.getAll())
    return (all || []).sort((a, b) => b.createdAt - a.createdAt)
  } catch {
    return []
  }
}

export async function putBook(book: Book): Promise<void> {
  try {
    await tx('readwrite', (s) => s.put(book))
  } catch (e) {
    console.warn('保存书籍失败', e)
  }
}

export async function putBooks(books: Book[]): Promise<void> {
  try {
    const db = await openDB()
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite')
      const store = t.objectStore(STORE)
      books.forEach((b) => store.put(b))
      t.oncomplete = () => resolve()
      t.onerror = () => reject(t.error)
    })
  } catch (e) {
    console.warn('批量保存失败', e)
  }
}

export async function deleteBooks(ids: string[]): Promise<void> {
  try {
    const db = await openDB()
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite')
      const store = t.objectStore(STORE)
      ids.forEach((id) => store.delete(id))
      t.oncomplete = () => resolve()
      t.onerror = () => reject(t.error)
    })
  } catch (e) {
    console.warn('删除失败', e)
  }
}

export async function clearBooks(): Promise<void> {
  try {
    await tx('readwrite', (s) => s.clear())
  } catch {
    /* ignore */
  }
}

function metaTx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(META, mode)
        const req = fn(t.objectStore(META))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  try {
    return await metaTx<T | undefined>('readonly', (s) => s.get(key))
  } catch {
    return undefined
  }
}

export async function setMeta(key: string, value: any): Promise<void> {
  try {
    await metaTx('readwrite', (s) => s.put(value, key))
  } catch (e) {
    console.warn('保存本地元数据失败', e)
  }
}
