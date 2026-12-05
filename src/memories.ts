import { useEffect, useRef, useState } from 'react'

export type Metadata = { title: string; date: string; note: string }
type SavedMemory = Metadata & { id: string; created: number; image: Blob }
export type Memory = Metadata & { id: string; url: string; example?: boolean }

export const examples: Memory[] = [
  { id: 'example-cabin', title: '雪中的小屋', date: '', note: '', url: `${import.meta.env.BASE_URL}memories/cabin.webp`, example: true },
  { id: 'example-cocoa', title: '暖暖的热可可', date: '', note: '', url: `${import.meta.env.BASE_URL}memories/cocoa.webp`, example: true },
  { id: 'example-market', title: '十二月的灯火', date: '', note: '', url: `${import.meta.env.BASE_URL}memories/market.webp`, example: true },
  { id: 'example-forest', title: '寂静的树林', date: '', note: '', url: `${import.meta.env.BASE_URL}memories/forest.webp`, example: true },
]

let database: Promise<IDBDatabase> | undefined
function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('winter-memories', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' })
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); database = undefined }
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  }).catch(error => { database = undefined; throw error })
  return database
}

async function query<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('photos', mode)
    const request = run(transaction.objectStore('photos'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = () => reject(transaction.error ?? request.error)
    transaction.onerror = () => reject(transaction.error ?? request.error)
  })
}

export const imageAccept = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'
async function normalize(file: File) {
  const supported = /^image\/(jpeg|png|webp)$/.test(file.type) || (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name))
  if (!supported) throw new Error('不支持此图片格式。')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1700 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法处理此图片。')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('图片编码失败。')), 'image/webp', .88,
    ))
  } finally {
    bitmap.close()
  }
}

export function useMemoryLibrary() {
  const [photos, setPhotos] = useState<Memory[]>([])
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const urls = useRef(new Map<string, string>())
  const alive = useRef(true)
  const uploading = useRef(false)
  function view({ image, id, title, date, note }: SavedMemory): Memory {
    const url = urls.current.get(id) ?? URL.createObjectURL(image)
    urls.current.set(id, url)
    return { id, url, title, date, note }
  }
  useEffect(() => {
    alive.current = true
    void query<SavedMemory[]>('readonly', store => store.getAll()).then(records => {
      if (!alive.current) return
      setPhotos(records.sort((a, b) => a.created - b.created || a.id.localeCompare(b.id)).map(view))
    }).catch(() => {
      if (alive.current) setNotice('此浏览器无法使用本地照片存储。')
    }).finally(() => { if (alive.current) setReady(true) })
    const currentUrls = urls.current
    return () => {
      alive.current = false
      currentUrls.forEach(url => URL.revokeObjectURL(url))
      currentUrls.clear()
    }
  }, [])
  async function add(files: File[]) {
    if (!files.length || uploading.current) return
    uploading.current = true
    setBusy(true)
    setNotice('')
    let saved = 0
    let failed = 0
    for (const file of files) {
      try {
        const image = await normalize(file)
        const photo: SavedMemory = {
          image, id: crypto.randomUUID(), created: Date.now(),
          title: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 100) || '未命名回忆',
          date: '', note: '',
        }
        await query('readwrite', store => store.add(photo))
        if (alive.current) {
          const memory = view(photo)
          setPhotos(previous => [...previous, memory])
        }
        saved++
      } catch {
        failed++
      }
    }
    uploading.current = false
    if (alive.current) {
      setBusy(false)
      setNotice([
        saved ? `已添加 ${saved} 张回忆到你的圣诞树` : '',
        failed ? `有 ${failed} 张照片未能保存，请检查文件格式和剩余存储空间。` : '',
      ].filter(Boolean).join(' '))
    }
  }
  async function save(id: string, metadata: Metadata) {
    try {
      const db = await openDatabase()
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('photos', 'readwrite')
        const store = transaction.objectStore('photos')
        const request = store.get(id)
        request.onsuccess = () => {
          if (!request.result) { transaction.abort(); return }
          store.put({ ...request.result, ...metadata })
        }
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
        transaction.onerror = () => reject(transaction.error)
      })
      setPhotos(previous => previous.map(photo => photo.id === id ? { ...photo, ...metadata } : photo))
      return true
    } catch {
      setNotice('未能保存这张回忆的修改。')
      return false
    }
  }
  async function remove(id: string) {
    try {
      await query('readwrite', store => store.delete(id))
      const url = urls.current.get(id)
      if (url) URL.revokeObjectURL(url)
      urls.current.delete(id)
      setPhotos(previous => previous.filter(photo => photo.id !== id))
      return true
    } catch {
      setNotice('未能移除这张回忆。')
      return false
    }
  }
  return { photos, ready, notice, setNotice, busy, add, save, remove }
}
