import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Memory } from './memories'
import type { Motion } from './motion'
import { TAU, TREE_HEIGHT, treeRadius } from './particles'

const frontSlots = [
  [-.49, 4.11, .70, -.16],
  [.73, 3.36, .76, .16],
  [-.91, 2.51, 1.17, -.13],
  [.75, 1.46, 1.55, .18],
  [-1.47, 1.09, .83, -.16],
  [.12, 2.30, 1.43, .07],
]
function photoSlot(index: number, count: number) {
  if (count <= frontSlots.length) return frontSlots[index]
  const h = .12 + Math.pow((index * .382) % 1, 1.34) * .69
  const angle = index * 2.39996
  const r = treeRadius(h) + .12
  return [Math.cos(angle) * r, .17 + TREE_HEIGHT * h, Math.sin(angle) * r, Math.sin(index * 4) * .19]
}

function useFramedPhoto(url: string | null, detail = false) {
  const [texture, setTexture] = useState<{ url: string; image: THREE.CanvasTexture; aspect: number } | null>(null)
  useEffect(() => {
    if (!url) {
      setTexture(null)
      return
    }
    let live = true
    let current: THREE.CanvasTexture | undefined
    const image = new Image()
    image.onload = () => {
      if (!live) return
      const scale = (detail ? 1024 : 320) / Math.max(image.naturalWidth, image.naturalHeight)
      const width = Math.max(1, Math.round(image.naturalWidth * scale))
      const height = Math.max(1, Math.round(image.naturalHeight * scale))
      const border = Math.max(2, Math.round(Math.min(width, height) * .052))
      const canvas = document.createElement('canvas')
      canvas.width = width + border * 2
      canvas.height = height + border * 2
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const gilding = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
      gilding.addColorStop(0, '#f9e7bb')
      gilding.addColorStop(.34, '#b88e50')
      gilding.addColorStop(.70, '#6e4c29')
      gilding.addColorStop(1, '#dfbd7c')
      ctx.fillStyle = gilding
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      const bevels = [
        { offset: .14, color: '#fff0cb', width: .20 },
        { offset: .53, color: '#493119', width: .13 },
        { offset: .76, color: '#efd399', width: .13 },
      ]
      for (const bevel of bevels) {
        const edge = border * bevel.offset
        ctx.strokeStyle = bevel.color
        ctx.lineWidth = Math.max(.6, border * bevel.width)
        ctx.strokeRect(edge, edge, canvas.width - edge * 2, canvas.height - edge * 2)
      }
      ctx.drawImage(image, border, border, width, height)
      current = new THREE.CanvasTexture(canvas)
      current.colorSpace = THREE.SRGBColorSpace
      current.anisotropy = 4
      setTexture({ url, image: current, aspect: canvas.width / canvas.height })
    }
    image.src = url
    return () => {
      live = false
      image.onload = null
      current?.dispose()
    }
  }, [url, detail])
  return texture?.url === url ? texture : null
}

function PhotoCard({ photo, index, count, motion, focused, reduced, registry }: {
  photo: Memory; index: number; count: number; motion: Motion; focused: boolean; reduced: boolean; registry: Map<string, THREE.Mesh>
}) {
  const mesh = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>(null)
  const thumbnail = useFramedPhoto(photo.url)
  const detail = useFramedPhoto(focused ? photo.url : null, true)
  const texture = detail ?? thumbnail
  const slot = useMemo(() => photoSlot(index, count), [index, count])
  const target = useMemo(() => new THREE.Vector3(), [])
  const focus = useRef(0)
  const reveal = useRef(0)
  const time = useRef(0)
  useEffect(() => {
    const object = mesh.current
    if (!object) return
    registry.set(photo.id, object)
    return () => { registry.delete(photo.id) }
  }, [photo.id, registry])
  useFrame(({ camera, size: viewport }, delta) => {
    const card = mesh.current
    if (!card) return
    const dt = Math.min(delta, .05)
    time.current += reduced ? 0 : dt
    const focusTarget = focused ? 1 : 0
    focus.current = reduced ? focusTarget : THREE.MathUtils.damp(focus.current, focusTarget, 7, dt)
    const amount = focus.current < .002 ? 0 : focus.current
    const arc = reduced ? 0 : Math.sin(amount * Math.PI)
    reveal.current = THREE.MathUtils.damp(reveal.current, motion.reveal, reduced ? 30 : 5 + index % 4, dt)
    const t = time.current
    const [x, y, z, tilt] = slot
    const angle = Math.atan2(z, x) + motion.spread * (.31 + .15 * Math.sin(index))
    const radius = Math.hypot(x,z) + motion.spread * (1.55 + (index % 4) * .33)
    const drift = Math.sin(t * .89 + index * 2)
    const facing = Math.cos(angle - motion.spin - Math.atan2(camera.position.z, camera.position.x))
    const positionFade = count > 6 ? THREE.MathUtils.smoothstep(facing, -.66, .34) : 1
    const ambientOpacity = reveal.current * (1 - motion.playback * .67)
      * THREE.MathUtils.lerp(positionFade, 1, motion.spread)
    const visibility = THREE.MathUtils.lerp(ambientOpacity, 1, amount)
    card.visible = Boolean(card.material.map) && visibility > .03
    card.material.opacity = visibility
    if (!card.visible) return

    card.position.set(Math.cos(angle) * radius, y + drift * (.04 + motion.spread * .17),
      Math.sin(angle) * radius)
    const aspect = texture?.aspect ?? 1
    const depth = 5.65
    const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) * depth
    const focusWidth = viewHeight * Math.min(.64 * aspect, .74 * viewport.width / Math.max(viewport.height, 1))
    if (amount > 0) {
      camera.getWorldDirection(target).multiplyScalar(depth).add(camera.position)
      card.parent?.worldToLocal(target)
      card.position.lerp(target, amount)
      card.position.y += arc * .20
    }

    card.lookAt(camera.position)
    const arriving = reduced ? 0 : 1 - reveal.current
    const turn = index % 2 ? 1 : -1
    card.rotateY((Math.cos(index * TAU * .382) * .20 + turn * arriving * 1.02) * (1 - amount) + turn * arc * .39)
    const rotation = tilt + Math.sin(t * .91 + index) * .037 + motion.spread * Math.sin(index + 1) * .18 + turn * arriving * .41
    card.rotateZ(rotation * (1 - amount) + turn * arc * .17)
    const normalWidth = Math.max(.235, .53 * Math.min(1, Math.sqrt(11 / count))) * Math.min(1, aspect)
      * (1 - arriving * .46)
    const width = THREE.MathUtils.lerp(normalWidth, focusWidth, amount)
    card.renderOrder = amount > .05 ? 9 : 4
    card.scale.set(width, width / aspect, 1)
  })
  return <mesh ref={mesh} name={photo.id} visible={false} renderOrder={4}>
    <planeGeometry args={[1,1]}/>
    <meshBasicMaterial map={texture?.image ?? null} transparent opacity={0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide}/>
  </mesh>
}
export function PhotoCards({ photos, motion, focusedId, reduced, registry }: {
  photos: Memory[]; motion: Motion; focusedId: string | null; reduced: boolean; registry: Map<string, THREE.Mesh>
}) {
  return photos.map((photo, index) => <PhotoCard key={photo.id} photo={photo} index={index} count={photos.length}
    motion={motion} focused={photo.id === focusedId} reduced={reduced} registry={registry} />)
}
