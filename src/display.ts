import { useEffect, useRef, useState } from 'react'

export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

export function useActivePage() {
  const [active, setActive] = useState(() => !document.hidden)
  useEffect(() => {
    const visible = () => setActive(!document.hidden)
    const blur = () => setActive(false)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('focus', visible)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('focus', visible)
      window.removeEventListener('blur', blur)
    }
  }, [])
  return active
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitFullscreenEnabled?: boolean
  webkitExitFullscreen?: () => void
}
type FullscreenRoot = HTMLElement & { webkitRequestFullscreen?: () => void }
type FullscreenMode = 'native' | 'immersive' | null

export function useFullscreen() {
  const doc: FullscreenDocument = document
  const root: FullscreenRoot = document.documentElement
  const [mode, setMode] = useState<FullscreenMode>(null)
  const pending = useRef(false)

  useEffect(() => {
    const sync = () => {
      const fullscreen = doc.fullscreenElement || doc.webkitFullscreenElement
      setMode(current => fullscreen ? 'native' : current === 'native' ? null : current)
    }
    sync()
    doc.addEventListener('fullscreenchange', sync)
    doc.addEventListener('webkitfullscreenchange', sync)
    return () => {
      doc.removeEventListener('fullscreenchange', sync)
      doc.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [doc])

  async function toggle() {
    if (pending.current) return
    if (mode === 'immersive') {
      setMode(null)
      return
    }
    pending.current = true
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen()
      else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.()
      else if (doc.fullscreenEnabled && root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' })
      } else if (doc.webkitFullscreenEnabled && root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen()
      } else setMode('immersive')
    } catch {
      if (!mode) setMode('immersive')
    } finally {
      pending.current = false
    }
  }

  return { fullscreen: mode, toggleFullscreen: toggle }
}
