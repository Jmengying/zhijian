import { create } from 'zustand'
import type { Book } from '../types'

type Page = 'library' | 'discover' | 'stats' | 'profile'
export interface ToastItem {
  id: string
  msg: string
  type?: 'success' | 'error' | 'info'
}

interface UIState {
  page: Page
  setPage: (p: Page) => void
  readerId: string | null
  readerStart: { chapter: number; percent: number; page?: number } | null
  openReader: (id: string, start?: { chapter: number; percent: number; page?: number }) => void
  closeReader: () => void
  detailId: string | null
  openDetail: (id: string) => void
  closeDetail: () => void
  importOpen: boolean
  setImportOpen: (v: boolean) => void
  readerSettingsOpen: boolean
  setReaderSettingsOpen: (v: boolean) => void
  toasts: ToastItem[]
  toast: (msg: string, type?: ToastItem['type']) => void
  dismiss: (id: string) => void
  pendingDetailBook: Book | null
  setPendingDetailBook: (b: Book | null) => void
}

export const useUI = create<UIState>((set, get) => ({
  page: 'library',
  setPage: (page) => set({ page }),
  readerId: null,
  readerStart: null,
  openReader: (id, start) => set({ readerId: id, readerStart: start || null, detailId: null }),
  closeReader: () => set({ readerId: null, readerStart: null }),
  detailId: null,
  openDetail: (id) => set({ detailId: id }),
  closeDetail: () => set({ detailId: null }),
  importOpen: false,
  setImportOpen: (importOpen) => set({ importOpen }),
  readerSettingsOpen: false,
  setReaderSettingsOpen: (readerSettingsOpen) => set({ readerSettingsOpen }),
  toasts: [],
  toast: (msg, type = 'success') => {
    const id = Math.random().toString(36).slice(2)
    set((s) => ({ toasts: [...s.toasts, { id, msg, type }] }))
    window.setTimeout(() => get().dismiss(id), 2600)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  pendingDetailBook: null,
  setPendingDetailBook: (pendingDetailBook) => set({ pendingDetailBook }),
}))
