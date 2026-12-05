import gsap from 'gsap'
import { Eye, EyeOff, Images, Maximize, Minimize, MousePointer2, Move, Play, Plus, Square, RotateCcw, Settings2, SkipForward, TreePine, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useMemo, useReducer, useRef, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { MathUtils, Vector3, type Camera, type Mesh } from 'three'
import { Album } from './album'
import { useActivePage, useFullscreen, useMedia } from './display'
import { Blessing, EnergyRelease, IntroSelection, ThemeSettings, launchSparks, readRecipient, storeRecipient, type LaunchSpark } from './intro-settings'
import { examples, imageAccept, useMemoryLibrary } from './memories'
import { createOpeningMotion, introTimeline, isExploded, isInteractive, isIntro, transition, type SceneState } from './motion'
import { PhotoCards } from './photo-cards'
import { Scene } from './scene'
import { useSceneInput } from './scene-input'
import { readTheme, storeTheme, themeById, useSceneTheme, type ThemeId } from './themes'
import './style.css'

function App() {
  const motion = useMemo(createOpeningMotion, [])
  const [state, send] = useReducer(transition, { mode: 'INTRO_SETUP' } satisfies SceneState)
  const [uiVisible, setUiVisible] = useState(false)
  const [themeId, setThemeId] = useState(readTheme)
  const [sparks, setSparks] = useState<LaunchSpark[]>([])
  const launchLocked = useRef(false)
  const experience = useRef<HTMLElement>(null)
  const compact = useMedia('(max-width: 720px), (pointer: coarse)')
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const active = useActivePage()
  const { fullscreen, toggleFullscreen } = useFullscreen()
  const theme = themeById(themeId)
  const sceneTheme = useSceneTheme(theme, experience, reduced)
  const library = useMemoryLibrary()
  const photos = library.photos.length ? library.photos : examples
  const [albumOpen, setAlbumOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [recipient, setRecipient] = useState(readRecipient)
  const [settingsNotice, setSettingsNotice] = useState('')
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const registry = useRef(new Map<string, Mesh>())
  const camera = useRef<Camera>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const uploadInput = useRef<HTMLInputElement>(null)
  const flash = useRef<HTMLDivElement>(null)
  const starOnScreen = useMemo(() => new Vector3(), [])
  const progress = useRef<HTMLDivElement>(null)
  const intro = useRef<ReturnType<typeof introTimeline>>(null)
  const scattering = useRef<gsap.core.Timeline>(null)
  const darkening = useRef<gsap.core.Tween>(null)
  const upload = () => uploadInput.current?.click()
  const opening = isIntro(state)
  const setup = state.mode === 'INTRO_SETUP'
  const handoff = state.mode === 'INTRO_HANDOFF'
  const exploded = isExploded(state)
  const interactive = isInteractive(state)
  const focusedId = photos.some(photo => photo.id === selectedPhoto) ? selectedPhoto : null
  const lightsDown = focusedId !== null
  const dragging = state.mode === 'DRAGGING_VIEW'
  const notice = library.notice || settingsNotice

  function resetPhoto() {
    setPlaying(false)
    setSelectedPhoto(null)
  }
  function toggleTree() {
    resetPhoto()
    send({ type: 'toggle' })
  }
  function selectTheme(id: ThemeId) {
    setThemeId(id)
    storeTheme(id)
  }
  function beginIntro(recipientName: string, origins: Parameters<typeof launchSparks>[0]) {
    if (!setup || launchLocked.current) return
    launchLocked.current = true
    const bounds = viewRef.current?.getBoundingClientRect()
    const projected = camera.current ? starOnScreen.set(0, motion.starY, 0).project(camera.current) : null
    if (bounds && projected && !reduced) {
      const x = bounds.left + (projected.x + 1) * bounds.width / 2
      const y = bounds.top + (1 - projected.y) * bounds.height / 2
      setSparks(launchSparks(origins, themeId, x, y))
    }
    storeTheme(themeId)
    setRecipient(recipientName)
    storeRecipient(recipientName)
    resetPhoto()
    setSettingsNotice('')
    send({ type: 'begin' })
  }
  function replayIntro() {
    resetPhoto()
    setSparks([])
    setSettingsNotice('')
    send({ type: 'replay' })
  }
  function dismissPhotoOutsideScene(event: MouseEvent<HTMLElement>) {
    if (!focusedId || !(event.target instanceof Node) || viewRef.current?.contains(event.target)) return
    resetPhoto()
  }
  function applyTheme(id: ThemeId, value: string, replay: boolean) {
    selectTheme(id)
    setRecipient(value)
    const saved = storeRecipient(value)
    setSettingsOpen(false)
    if (replay) replayIntro()
    else setSettingsNotice(saved ? '主题设置已保存' : '主题已应用')
  }
  function selectPhoto(id: string) {
    if (!interactive) return
    setPlaying(false)
    setSelectedPhoto(id)
  }
  function togglePlayback() {
    if (playing || focusedId) {
      resetPhoto()
      return
    }
    setSelectedPhoto(photos[0].id)
    setPlaying(true)
  }
  function move(dx: number, dy: number) {
    motion.azimuth -= dx * .0075
    motion.elevation = MathUtils.clamp(motion.elevation + dy * .0044, -.21, .34)
  }

  function zoom(factor: number) {
    motion.zoom = MathUtils.clamp(motion.zoom * factor, .70, compact ? 1.32 : 1.46)
  }
  const input = useSceneInput({
    enabled: active && (interactive || dragging) && !albumOpen && !settingsOpen, viewRef, camera, cards: registry.current,
    toggle: toggleTree, select: selectPhoto, dismissPhoto: focusedId ? resetPhoto : undefined, move, zoom,
    startDrag: () => send({ type: 'drag' }), endDrag: () => send({ type: 'release' }),
  })

  useEffect(() => {
    if (!playing || !interactive || !active || albumOpen || settingsOpen || photos.length < 2) return
    const timer = window.setTimeout(() => {
      const index = photos.findIndex(photo => photo.id === focusedId)
      setSelectedPhoto(photos[(index + 1) % photos.length].id)
    }, 3600)
    return () => window.clearTimeout(timer)
  }, [playing, focusedId, interactive, active, albumOpen, settingsOpen, photos])

  useEffect(() => {
    if (!focusedId || albumOpen || settingsOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') resetPhoto()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [focusedId, albumOpen, settingsOpen])

  useEffect(() => {
    if (!settingsNotice) return
    const timer = window.setTimeout(() => setSettingsNotice(''), 3800)
    return () => window.clearTimeout(timer)
  }, [settingsNotice])

  useEffect(() => {
    Object.assign(motion, createOpeningMotion())
    experience.current?.style.setProperty("--setup-opacity", "1")
    if (flash.current) flash.current.style.opacity = '0'
    if (setup) {
      launchLocked.current = false
      return
    }
    const timeline = introTimeline(motion, send, reduced)
    intro.current = timeline
    timeline.eventCallback('onUpdate', () => {
      if (flash.current) {
        flash.current.style.opacity = String(motion.flash * .66)
        if (motion.flash > 0 && camera.current && viewRef.current) {
          starOnScreen.set(0, motion.starY, 0).project(camera.current)
          const height = (1 - starOnScreen.y) * viewRef.current.clientHeight / 2
          flash.current.style.setProperty('--flash-y', height + 'px')
        }
      }
      if (motion.panelFade < 1 || experience.current?.style.getPropertyValue('--setup-opacity') !== '0') {
        experience.current?.style.setProperty('--setup-opacity', String(1 - motion.panelFade))
      }
      if (progress.current) progress.current.style.transform = `scaleX(${timeline.progress()})`
    })
    return () => {
      timeline.kill()
      intro.current = null
    }
  }, [motion, setup, starOnScreen])
  useEffect(() => {
    if (opening && !setup) intro.current?.paused(!active || settingsOpen || albumOpen)
  }, [opening, setup, active, settingsOpen, albumOpen])

  useEffect(() => {
    const tween = gsap.timeline({ paused: true }).to(motion, { spread: exploded ? 1 : 0,
      duration: reduced ? .01 : exploded ? 1.62 : 1.8, ease: 'power3.inOut' })
    scattering.current = tween
    return () => { tween.kill() }
  }, [exploded, motion, reduced])
  useEffect(() => { scattering.current?.paused(!active) }, [active, exploded, reduced])

  useEffect(() => {
    const tween = gsap.to(motion, { playback: lightsDown ? .41 : 0, paused: true,
      duration: reduced ? .01 : .68, ease: 'sine.inOut' })
    darkening.current = tween
    return () => { tween.kill() }
  }, [lightsDown, motion, reduced])
  useEffect(() => { darkening.current?.paused(!active) }, [active, lightsDown, reduced])

  return <main ref={experience} className="experience" data-theme={themeId} data-fullscreen={fullscreen ?? undefined}
    onClickCapture={dismissPhotoOutsideScene} data-state={state.mode} data-opening={opening} data-focused-photo={focusedId ?? undefined}>
    <div className="atmosphere" aria-hidden="true" />
    <div className="view" ref={viewRef} {...input} aria-label="可交互的立体圣诞树">
      <Scene motion={motion} theme={sceneTheme} crystal={theme.id === "ice"} reduced={reduced} active={active}
        opening={opening} rotating={!opening && !dragging} onCamera={value => { camera.current = value }}>
        <PhotoCards photos={photos} focusedId={focusedId} motion={motion} reduced={reduced} registry={registry.current}/>
      </Scene>
    </div>
    <div className="exposure" ref={flash} aria-hidden="true" />
    <button className="icon-button ui-toggle" aria-label={uiVisible ? '隐藏界面' : '显示界面'}
      title={uiVisible ? '隐藏界面' : '显示界面'} aria-expanded={uiVisible} aria-controls="toolbar scene-controls"
      onClick={() => setUiVisible(value => !value)}>{uiVisible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
    {(uiVisible || fullscreen) && <button
      className="icon-button fullscreen-toggle"
      title={fullscreen === 'immersive' ? '退出沉浸模式' : fullscreen ? '退出全屏' : '进入全屏'}
      aria-label={fullscreen ? '退出全屏' : '进入全屏'} aria-pressed={!!fullscreen}
      onClick={() => {
        if (!fullscreen) setUiVisible(false)
        void toggleFullscreen()
      }}>{fullscreen ? <Minimize size={17}/> : <Maximize size={17}/>}</button>}
    <div className="topbar" id="toolbar" hidden={!uiVisible}>
      <div className="brand"><span className="mark"><TreePine size={20} strokeWidth={1.3}/></span><span>圣诞树</span></div>
      <div className="top-actions">
        {!opening && <button className="quiet settings-button" onClick={() => setSettingsOpen(true)}><Settings2 size={16}/><span>切换主题</span></button>}
        <button className="icon-button" aria-label="打开回忆相册" onClick={() => setAlbumOpen(true)}><Images size={18}/></button>
        <button className="gold-button" disabled={!library.ready || library.busy} onClick={upload}><Plus size={17}/>{library.busy ? '正在添加…' : '添加回忆'}</button>
      </div>
      <input ref={uploadInput} type="file" accept={imageAccept} multiple hidden onChange={event => {
        void library.add(Array.from(event.currentTarget.files ?? []))
        event.currentTarget.value = ''
      }}/>
    </div>
    <h1 className="sr-only">圣诞树</h1>
    {(setup || handoff) && <IntroSelection selected={themeId} recipient={recipient} locked={handoff}
      onSelect={selectTheme} onBegin={beginIntro}/>}
    {handoff && <EnergyRelease sparks={sparks}/>}
    {(state.mode === 'INTRO_REVEAL' || !opening) && <Blessing recipient={recipient}/>}
    {uiVisible && !opening && !lightsDown && <div className="zoom-controls" role="group" aria-label="场景缩放">
      <button className="icon-button" title="放大" aria-label="放大" disabled={!interactive} onClick={() => zoom(1.16)}><ZoomIn size={17}/></button>
      <button className="icon-button" title="缩小" aria-label="缩小" disabled={!interactive} onClick={() => zoom(1 / 1.16)}><ZoomOut size={17}/></button>
    </div>}
    <footer className="controls" id="scene-controls" hidden={!uiVisible}>
      <span className="memory-count"><Images size={16}/>{library.photos.length ? `${library.photos.length} 张回忆` : '示例回忆'}</span>
      {setup ? <span/> : opening ? <div className="intro-status" role="status">
        <span>星尘汇聚中</span><div className="intro-track"><div ref={progress}/></div>
      </div> : <div className="dock" aria-label="场景控制">
        <button className="dock-action" disabled={!interactive} onClick={toggleTree}>
          <MousePointer2 size={16}/><span>{exploded ? '汇聚圣诞树' : '散开圣诞树'}</span>
        </button>
        <button className="dock-action" disabled={!interactive} onClick={togglePlayback}
          title={focusedId ? "放回放大的照片" : "在场景中依次放大照片"}>{focusedId ? <Square size={14}/> : <Play size={15}/>}
          <span>{playing ? '停止播放' : focusedId ? '放回照片' : '播放回忆'}</span>
        </button>
        <span className="dock-action drag-hint"><Move size={16}/><span>{dragging ? '正在旋转视角' : '长按拖动'}</span></span>
      </div>}
      {setup ? <span/> : opening
        ? <button className="quiet replay" onClick={() => intro.current?.progress(1)} title="跳过开场"><SkipForward size={15}/><span>跳过开场</span></button>
        : <button className="quiet replay" disabled={!interactive} title="重播开场" onClick={replayIntro}>
          <RotateCcw size={15}/><span>重播开场</span>
        </button>}
    </footer>
    {uiVisible && !albumOpen && !settingsOpen && notice && <div className="toast" role="status">{notice}
      <button className="quiet" onClick={() => { library.setNotice(''); setSettingsNotice('') }} aria-label="关闭提示">×</button></div>}
    {settingsOpen && <ThemeSettings selected={themeId} recipient={recipient} onApply={applyTheme} onClose={() => setSettingsOpen(false)}/>}
    {albumOpen && <Album photos={library.photos} busy={library.busy} notice={library.notice} onClose={() => setAlbumOpen(false)}
      upload={upload} save={library.save} remove={library.remove}/>}
    <span role="status" className="sr-only">{focusedId ? '照片已放大，点击页面任意位置可归位。' : ''}</span>
  </main>
}
createRoot(document.getElementById('root')!).render(<App />)
