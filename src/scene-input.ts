import { useEffect, useMemo, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import { Raycaster, Vector2, Vector3, type Camera, type Mesh } from 'three'

const TAP_MAX_MS = 250
const DOUBLE_MS = 290
const HOLD_MS = 350
const TAP_SLOP = 8

type Tap = { x: number; y: number; time: number }
type Contact = { x: number; y: number; touch: boolean }
type Press = {
  pointer: number; x: number; y: number; lastX: number; lastY: number
  time: number; timer: number; moved: boolean; holding: boolean
}
type Options = {
  enabled: boolean; viewRef: RefObject<HTMLDivElement | null>; camera: RefObject<Camera | null>
  cards: Map<string, Mesh>; toggle: () => void; select: (id: string) => void; dismissPhoto?: () => void; zoom: (factor: number) => void
  startDrag: () => void; move: (dx: number, dy: number) => void; endDrag: () => void
}

export function useSceneInput(options: Options) {
  const latest = useRef(options)
  latest.current = options
  const press = useRef<Press | null>(null)
  const pending = useRef<Tap | null>(null)
  const contacts = useRef(new Map<number, Contact>())
  const pinching = useRef(false)
  const separation = useRef(0)
  const ray = useMemo(() => new Raycaster(), [])
  const ndc = useMemo(() => new Vector2(), [])
  const projected = useMemo(() => new Vector3(), [])

  function clearTap() {
    pending.current = null
  }

  function finishPress() {
    const start = press.current
    press.current = null
    if (!start) return null
    window.clearTimeout(start.timer)
    if (start.holding) latest.current.endDrag()
    return start
  }

  useEffect(() => () => {
    clearTap()
    finishPress()
    contacts.current.clear()
    pinching.current = false
    separation.current = 0
  }, [options.enabled])

  useEffect(() => {
    const element = options.viewRef.current
    if (!element) return
    function wheel(event: WheelEvent) {
      if (!latest.current.enabled || pinching.current || press.current?.holding) return
      event.preventDefault()
      clearTap()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 320 : 1
      const delta = Math.max(-140, Math.min(140, event.deltaY * unit))
      latest.current.zoom(Math.exp(-delta * .0025))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [options.viewRef])

  function photoAt(event: PointerEvent<HTMLDivElement>) {
    const camera = latest.current.camera.current
    if (!camera) return undefined
    const rect = event.currentTarget.getBoundingClientRect()
    ndc.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    ray.setFromCamera(ndc, camera)
    const cards = Array.from(latest.current.cards.values()).filter(mesh => mesh.visible)
    const hit = ray.intersectObjects(cards, false)[0]?.object.name
    if (hit || event.pointerType !== 'touch') return hit

    let nearest: string | undefined
    let minimum = 19
    for (const card of cards) {
      card.getWorldPosition(projected).project(camera)
      if (Math.abs(projected.z) > 1) continue
      const distance = Math.hypot((projected.x - ndc.x) * rect.width / 2, (projected.y - ndc.y) * rect.height / 2)
      if (distance < minimum) {
        nearest = card.name
        minimum = distance
      }
    }
    return nearest
  }

  function touchDistance() {
    const points = Array.from(contacts.current.values()).filter(point => point.touch)
    if (points.length < 2) return 0
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
  }

  function finishPinch(pointer: number) {
    contacts.current.delete(pointer)
    if (contacts.current.size === 0) pinching.current = false
    separation.current = touchDistance()
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (pinching.current) finishPinch(event.pointerId)
    else contacts.current.delete(event.pointerId)
    if (press.current?.pointer !== event.pointerId) return
    clearTap()
    finishPress()
  }

  return {
    onContextMenu(event: MouseEvent<HTMLDivElement>) { event.preventDefault() },
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!latest.current.enabled || event.button !== 0) return
      const { pointerId: pointer, clientX: x, clientY: y } = event
      const touch = event.pointerType === 'touch'
      if (!touch && (!event.isPrimary || press.current || pinching.current)) return
      contacts.current.set(pointer, { x, y, touch })
      event.currentTarget.setPointerCapture(pointer)
      const distance = touchDistance()
      if (distance > 0 || pinching.current) {
        if (!pinching.current) {
          finishPress()
          clearTap()
        }
        pinching.current = true
        separation.current = distance
        return
      }
      if (press.current) return
      const timer = window.setTimeout(() => {
        const start = press.current
        if (start?.pointer !== pointer || !latest.current.enabled) return
        start.holding = true
        clearTap()
        latest.current.startDrag()
      }, HOLD_MS)
      press.current = { pointer, x, y, lastX: x, lastY: y, time: performance.now(), timer, moved: false, holding: false }
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const { pointerId: pointer, clientX: x, clientY: y } = event
      const contact = contacts.current.get(pointer)
      if (contact) { contact.x = x; contact.y = y }
      if (pinching.current) {
        const distance = touchDistance()
        if (latest.current.enabled && distance > 8 && separation.current > 8) latest.current.zoom(distance / separation.current)
        separation.current = distance
        return
      }
      const start = press.current
      if (start?.pointer === pointer) {
        if (start.holding) latest.current.move(x - start.lastX, y - start.lastY)
        if (Math.hypot(x - start.x, y - start.y) > TAP_SLOP) start.moved = true
        start.lastX = x
        start.lastY = y
      } else if (event.pointerType === 'mouse') {
        event.currentTarget.style.cursor = latest.current.enabled && photoAt(event) ? 'pointer' : ''
      }
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      if (pinching.current) {
        finishPinch(event.pointerId)
        return
      }
      contacts.current.delete(event.pointerId)
      if (press.current?.pointer !== event.pointerId) return
      const start = finishPress()!
      const time = performance.now()
      const { clientX: x, clientY: y } = event
      if (!latest.current.enabled || start.holding || start.moved || time - start.time >= TAP_MAX_MS ||
          Math.hypot(x - start.x, y - start.y) > TAP_SLOP) {
        clearTap()
        return
      }

      if (latest.current.dismissPhoto) {
        clearTap()
        latest.current.dismissPhoto()
        return
      }
      const id = photoAt(event)
      if (id) {
        clearTap()
        latest.current.select(id)
        return
      }
      const rect = event.currentTarget.getBoundingClientRect()
      const inScene = Math.abs(x - rect.left - rect.width / 2) < Math.max(rect.width * .28, 112)
        && y - rect.top > rect.height * .12 && y - rect.top < rect.height * .96
      const previous = pending.current
      clearTap()
      if (!inScene) return
      if (previous && time - previous.time <= DOUBLE_MS &&
          Math.hypot(previous.x - x, previous.y - y) <= 26) {
        latest.current.toggle()
      } else {
        pending.current = { x, y, time }
      }
    },
  }
}
