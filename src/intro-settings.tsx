import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Modal } from './album'

const storageKey = 'winter-memories-recipient'

export function readRecipient() {
  try { return localStorage.getItem(storageKey) ?? '' } catch { return '' }
}

export function storeRecipient(recipient: string) {
  try {
    localStorage.setItem(storageKey, recipient)
    return true
  } catch {
    return false
  }
}

function parseRecipient(value: string) {
  const text = value.trim()
  const wrapped = text.match(/^TO\s*[（(]\s*(.*?)\s*[）)](?:\s*的圣诞树)?$/i)
  if (wrapped) return wrapped[1].trim()
  const prefixed = text.match(/^TO(?:\s*[·：:]\s*|\s+)(.*)$/i)
  return prefixed ? prefixed[1].replace(/\s*的圣诞树$/, '').trim() : text
}

export function Blessing({ recipient, preview = false }: { recipient: string; preview?: boolean }) {
  return <section className={preview ? 'blessing-preview' : 'blessing'} aria-label={preview ? '祝福预览' : '圣诞祝福'}>
    <p className="blessing-recipient">TO · {recipient || 'YOU'}</p>
  </section>
}

export function IntroSettings({ recipient, onSave, onClose }: {
  recipient: string; onSave: (recipient: string) => void; onClose: () => void
}) {
  const [draft, setDraft] = useState(recipient)
  const formatted = parseRecipient(draft)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave(formatted)
  }
  return <Modal title="开场设置" onClose={onClose} className="intro-settings">
    <div className="album-content">
      <div className="modal-head">
        <div><h2>设置圣诞祝福对象</h2><p>称呼会出现在开场结尾的祝福里。</p></div>
        <button className="icon-button" onClick={onClose} aria-label="关闭开场设置"><X size={19}/></button>
      </div>
      <form className="edit-form" onSubmit={submit}>
        <label>收礼人名字或称呼
          <input name="recipient" value={draft} onChange={event => setDraft(event.target.value)}
            placeholder="例如：妈妈、小雨、Eagle" autoComplete="off" autoFocus maxLength={48}/>
        </label>
        <Blessing recipient={formatted} preview/>
        <div className="edit-actions">
          <button className="quiet" type="button" onClick={onClose}>取消</button>
          <button className="gold-button" type="submit">确认</button>
        </div>
      </form>
    </div>
  </Modal>
}
