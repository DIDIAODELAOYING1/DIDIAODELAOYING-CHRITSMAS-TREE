import gsap from 'gsap'

export const GALAXY_HEIGHT = .035
const TREE_STAR_HEIGHT = 5.61

export type IntroPhase =
  | 'INTRO_HANDOFF' | 'INTRO_BASE' | 'INTRO_PULLBACK' | 'INTRO_STAR_RISE' | 'INTRO_SPIRAL_BUILD'
  | 'INTRO_FORM_TREE' | 'INTRO_REVEAL'

type RestingState = 'IDLE_TREE' | 'EXPLODED'
export type SceneState =
  | { mode: 'INTRO_SETUP' | IntroPhase | RestingState }
  | { mode: 'DRAGGING_VIEW'; returnTo: RestingState }

export type SceneEvent =
  | { type: 'phase'; phase: IntroPhase }
  | { type: 'ready' | 'begin' | 'replay' | 'toggle' | 'drag' | 'release' }

export const isIntro = (state: SceneState) => state.mode.startsWith('INTRO_')
export const isInteractive = (state: SceneState): state is { mode: RestingState } => state.mode === 'IDLE_TREE' || state.mode === 'EXPLODED'
export const isExploded = (state: SceneState) => state.mode === 'EXPLODED' ||
  ('returnTo' in state && state.returnTo === 'EXPLODED')

export function transition(state: SceneState, event: SceneEvent): SceneState {
  switch (event.type) {
    case 'phase': return isIntro(state) && state.mode !== 'INTRO_SETUP' ? { mode: event.phase } : state
    case 'ready': return isIntro(state) && state.mode !== 'INTRO_SETUP' ? { mode: 'IDLE_TREE' } : state
    case 'begin': return state.mode === 'INTRO_SETUP' ? { mode: 'INTRO_HANDOFF' } : state
    case 'replay': return isInteractive(state) ? { mode: 'INTRO_SETUP' } : state
    case 'toggle': return isInteractive(state) ? { mode: isExploded(state) ? 'IDLE_TREE' : 'EXPLODED' } : state
    case 'drag': return isInteractive(state) ? { mode: 'DRAGGING_VIEW', returnTo: state.mode } : state
    case 'release': return 'returnTo' in state ? { mode: state.returnTo } : state
  }
}

export const createOpeningMotion = () => ({
  star: .94, ignition: 1, preview: 1, panelFade: 0, starY: GALAXY_HEIGHT, holdStar: false,
  flash: 0, base: 0, pullback: 0, spiral: 0, comet: 0,
  formation: 0, reveal: 0, spread: 0, playback: 0,
  azimuth: 0, elevation: 0, zoom: 1, spin: 0,
})
export type Motion = ReturnType<typeof createOpeningMotion>

export function introTimeline(motion: Motion, send: (event: SceneEvent) => void, reduced: boolean) {
  const timeline = gsap.timeline({ paused: true, onComplete: () => send({ type: 'ready' }) })
  const phase = (name: IntroPhase, at: number) =>
    timeline.call(() => send({ type: 'phase', phase: name }), undefined, at)

  if (reduced) {
    timeline.set(motion, { star: 1, preview: 0, panelFade: 1, starY: TREE_STAR_HEIGHT,
      base: 1, pullback: 1, formation: 1, comet: 1 })
    phase('INTRO_REVEAL', 0)
    return timeline.to(motion, { reveal: 1, duration: .55, ease: 'sine.out' })
  }

  timeline.set(motion, { holdStar: true }, 0)
    .to(motion, { panelFade: 1, duration: .66, ease: 'sine.inOut' }, .20)

  const baseAt = 1.02
  phase('INTRO_BASE', baseAt)
  timeline.to(motion, { base: 1, duration: .94, ease: 'sine.inOut' }, baseAt)
    .to(motion, { flash: 1.27, duration: .15, ease: 'power2.in' }, baseAt)
    .to(motion, { flash: 0, duration: .78, ease: 'power3.out' }, baseAt + .25)

  const pullbackAt = baseAt + 1.08
  const pullbackDuration = 1.44
  phase('INTRO_PULLBACK', pullbackAt)
  timeline.to(motion, { pullback: 1, duration: pullbackDuration, ease: 'sine.inOut' }, pullbackAt)

  const riseAt = pullbackAt + pullbackDuration
  phase('INTRO_STAR_RISE', riseAt)
  timeline.set(motion, { holdStar: false }, riseAt)
    .to(motion, { starY: TREE_STAR_HEIGHT, star: 1, preview: 0, duration: 2.36, ease: 'sine.inOut' }, riseAt)

  const spiralAt = riseAt + .98
  phase('INTRO_SPIRAL_BUILD', spiralAt)
  timeline.to(motion, { spiral: 1, duration: .47, ease: 'sine.out' }, spiralAt)
    .to(motion, { comet: 1.10, duration: 3.88, ease: 'sine.inOut' }, spiralAt + .05)

  const formationAt = spiralAt + .83
  phase('INTRO_FORM_TREE', formationAt)
  timeline.to(motion, { formation: 1, duration: 3.06, ease: 'sine.inOut' }, formationAt)
    .to(motion, { spiral: 0, duration: .57, ease: 'sine.out' }, spiralAt + 3.47)

  const revealAt = spiralAt + 4.04
  phase('INTRO_REVEAL', revealAt)
  timeline.to(motion, { flash: 1, duration: .15, ease: 'power2.in' }, revealAt)
    .to(motion, { flash: 0, duration: 1.05, ease: 'power3.out' }, revealAt + .28)
    .to(motion, { reveal: 1, duration: 1.40, ease: 'sine.inOut' }, revealAt + .23)
  return timeline
}
