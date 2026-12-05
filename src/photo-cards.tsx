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
  const [texture, setTexture] = useState<{ url: string; image: THREE.CanvasTexture } | null>(null)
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
      const canvas = document.createElement('canvas')
      const scale = detail ? 3 : 1
      canvas.width = 256 * scale
      canvas.height = 296 * scale
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.scale(scale, scale)
      const gilding = ctx.createLinearGradient(0, 0, 256, 296)
      gilding.addColorStop(0, '#f9e7bb')
      gilding.addColorStop(.34, '#b88e50')
      gilding.addColorStop(.70, '#6e4c29')
      gilding.addColorStop(1, '#dfbd7c')
      ctx.fillStyle = gilding
      ctx.fillRect(0, 0, 256, 296)
      ctx.strokeStyle = '#fff0cb'
      ctx.lineWidth = 3
      ctx.strokeRect(2, 2, 252, 292)
      ctx.strokeStyle = '#493119'
      ctx.lineWidth = 2
      ctx.strokeRect(8, 8, 240, 280)
      ctx.strokeStyle = '#efd399'
      ctx.strokeRect(11, 11, 234, 274)

      const photoWidth = 226
      const photoHeight = 266
      ctx.fillStyle = '#23170f'
      ctx.fillRect(13, 13, 230, 270)
      if (detail) {
        const ratio = Math.min(photoWidth / image.naturalWidth, photoHeight / image.naturalHeight)
        const width = image.naturalWidth * ratio
        const height = image.naturalHeight * ratio
        ctx.drawImage(image, (256 - width) / 2, (296 - height) / 2, width, height)
      } else {
        const ratio = Math.max(photoWidth / image.naturalWidth, photoHeight / image.naturalHeight)
        const width = photoWidth / ratio
        const height = photoHeight / ratio
        ctx.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2,
          width, height, 15, 15, photoWidth, photoHeight)
      }
      current = new THREE.CanvasTexture(canvas)
      current.colorSpace = THREE.SRGBColorSpace
      current.anisotropy = 4
      setTexture({ url, image: current })
    }
    image.src = url
    return () => {
      live = false
      image.onload = null
      current?.dispose()
    }
  }, [url, detail])
  return texture?.url === url ? texture.image : null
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
    const aspect = 256 / 296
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
    const normalWidth = Math.max(.235, .49 * Math.min(1, Math.sqrt(11 / count))) * (1 - arriving * .46)
    const width = THREE.MathUtils.lerp(normalWidth, focusWidth, amount)
    card.renderOrder = amount > .05 ? 9 : 4
    card.scale.set(width, width / aspect, 1)
  })
  return <mesh ref={mesh} name={photo.id} visible={false} renderOrder={4}>
    <planeGeometry args={[1,1]}/>
    <meshBasicMaterial map={texture} transparent opacity={0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide}/>
  </mesh>
}
export function PhotoCards({ photos, motion, focusedId, reduced, registry }: {
  photos: Memory[]; motion: Motion; focusedId: string | null; reduced: boolean; registry: Map<string, THREE.Mesh>
}) {
  return photos.map((photo, index) => <PhotoCard key={photo.id} photo={photo} index={index} count={photos.length}
    motion={motion} focused={photo.id === focusedId} reduced={reduced} registry={registry} />)
}
