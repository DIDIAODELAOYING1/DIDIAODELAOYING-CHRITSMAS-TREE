import gsap from 'gsap'

export type IntroPhase =
  | 'INTRO_HANDOFF' | 'INTRO_BASE' | 'INTRO_STAR_RISE' | 'INTRO_SPIRAL_BUILD'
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

export const createMotion = () => ({
  star: 0, ignition: 0, preview: 0, panelFade: 0, starY: .30, flash: 0, base: 0, spiral: 0, comet: 0,
  formation: 0, reveal: 0, spread: 0, playback: 0,
  azimuth: 0, elevation: 0, zoom: 1, spin: 0,
})
export type Motion = ReturnType<typeof createMotion>
export const createOpeningMotion = () => ({
  ...createMotion(), star: .94, ignition: 1, preview: 1, starY: 5.03,
})

export function introTimeline(motion: Motion, send: (event: SceneEvent) => void, reduced: boolean) {
  const timeline = gsap.timeline({ paused: true, onComplete: () => send({ type: 'ready' }) })
  const phase = (name: IntroPhase, at: number) =>
    timeline.call(() => send({ type: 'phase', phase: name }), undefined, at)

  if (reduced) {
    timeline.set(motion, { star: 1, ignition: 1, preview: 0, panelFade: 1, starY: 5.61, base: 1, formation: 1, comet: 1 })
    phase('INTRO_REVEAL', 0)
    return timeline.to(motion, { reveal: 1, duration: .55, ease: 'sine.out' })
  }

  timeline.to(motion, { panelFade: 1, duration: .66, ease: 'sine.inOut' }, .20)
    .to(motion, { preview: 0, starY: .30, duration: .75, ease: 'sine.inOut' }, .67)

  const origin = 1.42
  phase('INTRO_BASE', origin)
  timeline.to(motion, { base: 1, duration: 1.26, ease: 'sine.inOut' }, origin)
    .to(motion, { flash: .88, duration: .15, ease: 'power2.in' }, origin)
    .to(motion, { flash: 0, duration: .94, ease: 'power3.out' }, origin + .27)

  phase('INTRO_STAR_RISE', origin + 1.26)
  timeline.to(motion, { starY: 5.61, star: 1, duration: 2.36, ease: 'sine.inOut' }, origin + 1.26)

  phase('INTRO_SPIRAL_BUILD', origin + 2.76)
  timeline.to(motion, { spiral: 1, duration: .47, ease: 'sine.out' }, origin + 2.76)
    .to(motion, { comet: 1.10, duration: 4.17, ease: 'sine.inOut' }, origin + 2.81)

  phase('INTRO_FORM_TREE', origin + 4.02)
  timeline.to(motion, { formation: 1, duration: 3.21, ease: 'sine.inOut' }, origin + 3.72)
    .to(motion, { spiral: 0, duration: .57, ease: 'sine.out' }, origin + 6.61)

  phase('INTRO_REVEAL', origin + 7.00)
  timeline.to(motion, { flash: 1, duration: .15, ease: 'power2.in' }, origin + 7.00)
    .to(motion, { flash: 0, duration: 1.05, ease: 'power3.out' }, origin + 7.28)
    .to(motion, { reveal: 1, duration: 1.40, ease: 'sine.inOut' }, origin + 7.23)
  return timeline
}
