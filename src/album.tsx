import { Camera, ImagePlus, Pencil, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Memory, Metadata } from './memories'

export function Modal({ title, onClose, children, className = '' }: {
  title: string; onClose: () => void; children: ReactNode; className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  return <dialog ref={dialog} className={'modal ' + className} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    {children}
  </dialog>
}

export function Album({ photos, busy, notice, onClose, upload, save, remove }: {
  photos: Memory[]; busy: boolean; notice: string; onClose: () => void; upload: () => void;
  save: (id: string, metadata: Metadata) => Promise<boolean>; remove: (id: string) => Promise<boolean>
}) {
  const [editing, edit] = useState<Memory | null>(null)
  const [working, setWorking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || working) return
    const data = new FormData(event.currentTarget)
    setWorking(true)
    if (await save(editing.id, {
      title: String(data.get('title')).trim() || '未命名回忆',
      date: String(data.get('date')), note: String(data.get('note')).trim(),
    })) edit(null)
    setWorking(false)
  }
  return <Modal title="回忆相册" onClose={onClose} className="album">
    <div className="album-content">
      <div className="modal-head"><div><h2>回忆相册</h2><p>照片保存在此浏览器中。</p></div>
        <button className="icon-button" onClick={onClose} aria-label="关闭相册"><X size={19}/></button></div>
      {editing ? <form className="edit-form" onSubmit={submit}>
        <img className="edit-preview" src={editing.url} alt="" />
        <label>标题<input name="title" defaultValue={editing.title} maxLength={100} required /></label>
        <label>日期<input name="date" type="date" defaultValue={editing.date} /></label>
        <label>备注<textarea name="note" rows={3} defaultValue={editing.note} maxLength={480} /></label>
        <div className="edit-actions">
          <button type="button" className="quiet" onClick={() => { edit(null); setConfirmDelete(false) }}>返回</button>
          {confirmDelete
            ? <button type="button" className="quiet danger" disabled={working} onClick={async () => {
              setWorking(true)
              if (await remove(editing.id)) { edit(null); setConfirmDelete(false) }
              setWorking(false)
            }}>确认移除</button>
            : <button type="button" className="quiet danger" disabled={working} aria-label="移除这张回忆"
                onClick={() => setConfirmDelete(true)}><Trash2 size={16}/></button>}
          <button className="gold-button" disabled={working}>保存修改</button>
        </div>
      </form> : <>
        <div className="album-list">
          {photos.map(photo => <button key={photo.id} className="album-entry" onClick={() => edit(photo)}>
            <img src={photo.url} alt="" /><span>{photo.title}</span><Pencil size={14}/>
          </button>)}
          {!photos.length && <div className="album-empty"><Camera size={24}/><p>添加第一张照片，把回忆挂上圣诞树。</p></div>}
        </div>
        <button className="gold-button" disabled={busy} onClick={upload}><ImagePlus size={16}/>{busy ? '正在添加照片…' : '添加照片'}</button>
      </>}
      {notice && <p className="album-notice" role="status">{notice}</p>}
    </div>
  </Modal>
}
