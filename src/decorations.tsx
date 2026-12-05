import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Motion } from './motion'
import { randomSequence, spiralPoint, TAU, TREE_HEIGHT, treeRadius } from './particles'

const ribbonVertex = /* glsl */ `
  varying vec2 coord;
  varying float height;
  void main() {
    coord = uv;
    height = (position.y - .23) / 5.26;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`
const ribbonFragment = /* glsl */ `
  varying vec2 coord;
  varying float height;
  uniform float strength, time, softness, written;
  void main() {
    float wave = pow(.5 + .5 * sin(coord.x * 91. - time * 2.), 3.);
    float ends = smoothstep(0., .055, coord.x) * (1. - smoothstep(.955, 1., coord.x));
    float across = pow(abs(cos(coord.y * 6.28319)), 3.);
    vec3 tint = mix(vec3(1., .66, .28), vec3(1., .93, .66), wave * .76);
    float alpha = ends * strength * (.36 + wave * .50) * mix(1., across, softness);
    float trail = smoothstep(-.004,.025,written - height);
    gl_FragColor = vec4(tint, alpha * trail);
  }
`

export function Garland({ motion, reduced, low }: { motion: Motion; reduced: boolean; low: boolean }) {
  const ribbon = useRef<THREE.Group>(null)
  const materialA = useRef<THREE.ShaderMaterial>(null)
  const materialB = useRef<THREE.ShaderMaterial>(null)
  const layers = useMemo(() => [
    { radius: .008, strength: 1, softness: 0, ref: materialA },
    { radius: .031, strength: .21, softness: .56, ref: materialB },
  ].map(layer => {
    const path = new THREE.CatmullRomCurve3(Array.from({length: 151}, (_, i) => spiralPoint(i / 150)))
    return { ...layer, geometry: new THREE.TubeGeometry(path, low ? 280 : 480, layer.radius, 5, false) }
  }), [low])
  useEffect(() => () => layers.forEach(layer => layer.geometry.dispose()), [layers])
  const time = useRef(0)
  useFrame((_, delta) => {
    time.current += reduced ? 0 : Math.min(delta, .05)
    const opacity = Math.min(motion.comet * 24, .75 + motion.reveal * .25) * (1 - motion.spread) ** 2 * (1 - motion.playback * .64)
    if (ribbon.current) ribbon.current.visible = opacity > .002
    for (const {ref, strength} of layers) {
      if (!ref.current) continue
      ref.current.uniforms.strength.value = strength * opacity
      ref.current.uniforms.time.value = time.current
      ref.current.uniforms.written.value = motion.comet
    }
  })
  return <group ref={ribbon} visible={false}>
    {layers.map(({ geometry, ref, softness }, index) => <mesh key={index} geometry={geometry}>
      <shaderMaterial ref={ref} vertexShader={ribbonVertex} fragmentShader={ribbonFragment}
        uniforms={{ strength: { value: 0 }, time: { value: 0 }, softness: { value: softness }, written: {value: 0} }}
        transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>)}
  </group>
}

export function Ornaments({ motion, low, reduced }: { motion: Motion; low: boolean; reduced: boolean }) {
  const balls = useRef<THREE.InstancedMesh>(null)
  const caps = useRef<THREE.InstancedMesh>(null)
  const time = useRef(0)
  const staging = useMemo(() => new THREE.Object3D(), [])
  const ornaments = useMemo(() => {
    const random = randomSequence(4175)
    return Array.from({length: low ? 31 : 52}, (_, index) => {
      const angle = index * 2.39996 + random() * .65
      const h = .06 + random() * .81
      const radius = treeRadius(h) * (.86 + random() * .12)
      const size = (.051 + random() * .042) * (1 - h * .33)
      return {
        size, angle, h, x: radius * Math.cos(angle), z: radius * Math.sin(angle), y: .17 + TREE_HEIGHT * h,
        burst: 1.55 + random() * .83,
        color: new THREE.Color(['#9e2539', '#d79339', '#f9e6bd', '#b0333b', '#f2c779'][index % 5]),
      }
    })
  }, [low])
  useFrame((_, delta) => {
    if (!balls.current || !caps.current) return
    time.current += reduced ? 0 : Math.min(delta,.05)
    balls.current.visible = caps.current.visible = motion.formation > .19
    if (!balls.current.visible) return
    const spread = motion.spread
    for (let i = 0; i < ornaments.length; i++) {
      const o = ornaments[i]
      const radius = o.burst * spread
      staging.position.set(o.x + Math.cos(o.angle + .32) * radius,
        o.y + spread * Math.sin(o.angle + time.current * .63) * .56,
        o.z + Math.sin(o.angle + .32) * radius)
      const emergence = THREE.MathUtils.smoothstep(motion.formation, o.h * .72 + .19, o.h * .72 + .27)
      const size = o.size * emergence * (.84 + motion.reveal * .16) * (1 - motion.playback * .53)
      staging.scale.setScalar(size)
      staging.updateMatrix()
      balls.current.setMatrixAt(i, staging.matrix)
      balls.current.setColorAt(i, o.color)
      staging.position.y += size
      staging.scale.set(size * .28, size * .29, size * .28)
      staging.updateMatrix()
      caps.current.setMatrixAt(i, staging.matrix)
    }
    balls.current.instanceMatrix.needsUpdate = true
    if (balls.current.instanceColor) balls.current.instanceColor.needsUpdate = true
    caps.current.instanceMatrix.needsUpdate = true
  })
  return <>
    <hemisphereLight args={['#fff5dc','#476f84',1.2]} />
    <directionalLight position={[-3,6,4]} color="#ffe0a8" intensity={2.0} />
    <directionalLight position={[4,2,-3]} color="#8baed7" intensity={.9} />
    <instancedMesh ref={balls} args={[undefined, undefined, ornaments.length]} frustumCulled={false} visible={false}>
      <sphereGeometry args={[1,low ? 12 : 20,low ? 8 : 13]} />
      <meshPhongMaterial shininess={93} specular="#fff5d4" />
    </instancedMesh>
    <instancedMesh ref={caps} args={[undefined, undefined, ornaments.length]} frustumCulled={false} visible={false}>
      <cylinderGeometry args={[1,1,1,8]} />
      <meshPhongMaterial color="#cf9c50" shininess={60} />
    </instancedMesh>
  </>
}
