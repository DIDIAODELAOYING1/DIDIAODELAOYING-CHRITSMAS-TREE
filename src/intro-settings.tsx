import { Sparkles, X } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { Modal } from './album'
import { themeById, themes, type ThemeId } from './themes'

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

export function Blessing({ recipient }: { recipient: string }) {
  return <section className="blessing" aria-label="圣诞祝福">
    <p className="blessing-title" lang="en">Merry Christmas</p>
    <p className="blessing-recipient">TO · {recipient || 'YOU'}</p>
  </section>
}

function ThemeChoices({ selected, onSelect, disabled = false }: {
  selected: ThemeId; onSelect: (id: ThemeId) => void; disabled?: boolean
}) {
  const [ripple, setRipple] = useState({ id: selected, count: 0 })
  return <div className="theme-orbs" role="group" aria-label="圣诞主题">
    {themes.map((theme, index) => (
      <button
        key={theme.id}
        type="button"
        className="theme-orb"
        aria-pressed={selected === theme.id}
        disabled={disabled}
        style={{ '--orb': theme.accentColor, '--orb-delay': `${index * -.42}s` } as CSSProperties}
        onClick={() => {
          setRipple(previous => ({ id: theme.id, count: previous.count + 1 }))
          onSelect(theme.id)
        }}
      >
        <span className="orb-light" data-orb={theme.id} aria-hidden="true">
          <span className="orb-dust" />
          {ripple.id === theme.id && ripple.count > 0 && <span className="orb-ripple" key={ripple.count} />}
        </span>
        <span className="orb-label">{theme.name}</span>
      </button>
    ))}
  </div>
}

type OrbOrigin = { id: ThemeId; x: number; y: number }

export type LaunchSpark = {
  x: number; y: number; dx: number; dy: number;
  bendX: number; bendY: number; size: number; delay: number; color: string
}

export function launchSparks(origins: OrbOrigin[], selected: ThemeId, starX: number, starY: number): LaunchSpark[] {
  return origins.flatMap((origin, index) => {
    const chosen = origin.id === selected
    const theme = themeById(origin.id)
    return Array.from({ length: chosen ? 28 : 13 }, (_, i) => {
      const angle = i * 2.39996 + index * .67
      const radius = 13 + (i % 9) * 4.4
      const dx = chosen ? starX - origin.x + Math.cos(angle) * 7 : Math.cos(angle) * radius * 1.8
      const dy = chosen ? starY - origin.y + Math.sin(angle) * 7 : Math.sin(angle) * radius - 12
      return {
        x: origin.x + Math.cos(angle) * (i % 4) * 5,
        y: origin.y + Math.sin(angle) * (i % 4) * 5,
        dx, dy, bendX: dx * .42 + Math.cos(angle) * radius,
        bendY: dy * .38 - 16 + Math.sin(angle) * radius * .58,
        size: 1.4 + (i % 5) * .63, delay: (i % 10) * .019,
        color: i % 4 === 0 ? theme.starColor : theme.accentColor,
      }
    })
  })
}

export function EnergyRelease({ sparks }: { sparks: LaunchSpark[] }) {
  if (!sparks.length) return null
  return <div className="energy-release" aria-hidden="true">
    {sparks.map((spark, i) => <i key={i} style={{
      left: spark.x, top: spark.y, width: spark.size, height: spark.size,
      '--spark-color': spark.color, '--dx': `${spark.dx}px`, '--dy': `${spark.dy}px`,
      '--bend-x': `${spark.bendX}px`, '--bend-y': `${spark.bendY}px`, animationDelay: `${spark.delay}s`,
    } as CSSProperties}/>)}
  </div>
}

export function IntroSelection({ selected, recipient, locked, onSelect, onBegin }: {
  selected: ThemeId; recipient: string; locked: boolean; onSelect: (id: ThemeId) => void
  onBegin: (recipient: string, origins: OrbOrigin[]) => void
}) {
  const [draft, setDraft] = useState(recipient)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked) return
    const origins = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-orb]')].map(orb => {
      const box = orb.getBoundingClientRect()
      return { id: themeById(orb.dataset.orb ?? '').id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
    })
    onBegin(parseRecipient(draft), origins)
  }
  return <section className="intro-selection" data-leaving={locked} aria-label="开场主题选择">
    <form className="selection-content" onSubmit={submit}>
      <h2 className="selection-title" aria-live="polite">{themeById(selected).name}</h2>
      <ThemeChoices selected={selected} onSelect={onSelect} disabled={locked}/>
      <div className="selection-entry">
        <label className="selection-recipient">
          <span className="sr-only">收礼人名字或昵称</span>
          <input name="recipient" value={draft} onChange={event => setDraft(event.target.value)}
            placeholder="收礼人名字或昵称" autoComplete="off" maxLength={48} disabled={locked}/>
        </label>
        <button className="gold-button start-miracle" type="submit" disabled={locked}><Sparkles size={17}/>开启圣诞奇迹</button>
      </div>
    </form>
  </section>
}

export function ThemeSettings({ selected, recipient, onApply, onClose }: {
  selected: ThemeId; recipient: string; onApply: (id: ThemeId, recipient: string, replay: boolean) => void; onClose: () => void
}) {
  const [theme, setTheme] = useState(selected)
  const [draft, setDraft] = useState(recipient)
  function apply(replay: boolean) { onApply(theme, parseRecipient(draft), replay) }
  return <Modal title="切换主题" onClose={onClose} className="intro-settings theme-settings">
    <div className="album-content">
      <div className="modal-head">
        <div><h2>切换主题</h2><p>{themeById(theme).name}</p></div>
        <button className="icon-button" onClick={onClose} aria-label="关闭主题设置"><X size={19}/></button>
      </div>
      <form className="edit-form" onSubmit={event => { event.preventDefault(); apply(false) }}>
        <ThemeChoices selected={theme} onSelect={setTheme}/>
        <label>收礼人名字或昵称
          <input name="recipient" value={draft} onChange={event => setDraft(event.target.value)}
            placeholder="收礼人名字或昵称" autoComplete="off" maxLength={48}/>
        </label>
        <div className="edit-actions">
          <button className="quiet" type="button" onClick={() => apply(true)}>回到开场</button>
          <button className="gold-button" type="submit">应用主题</button>
        </div>
      </form>
    </div>
  </Modal>
}
