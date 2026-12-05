import { Billboard } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { Particles, spiralPoint, TAU } from './particles'
import { Garland, Ornaments } from './decorations'
import { GALAXY_HEIGHT, type Motion } from './motion'
import type { SceneTheme } from './themes'
import { StarBloom } from './star-bloom'
import { TreeStar } from './tree-star'

const planeVertex = /* glsl */ `
  varying vec2 coord;
  void main() {
    coord = uv * 2. - 1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`
const cometFragment = /* glsl */ `
  varying vec2 coord;
  uniform float power;
  uniform vec3 meteorTint, glowTint;
  void main() {
    float r = length(coord);
    float a = (exp(-r * r * 61.) + .6 * exp(-r * r * 12.) + .25 * exp(-r * r * 4.))
      * (1. - smoothstep(.68, 1., r)) * power;
    gl_FragColor = vec4(mix(glowTint, meteorTint, exp(-r * r * 19.)), a);
  }
`
const floorFragment = /* glsl */ `
  varying vec2 coord;
  uniform float power;
  uniform float time;
  uniform vec3 galaxyCore, galaxyEdge;
  void main() {
    float r = length(coord);
    float drift = time * .045;
    vec2 p = coord + vec2(sin(drift), cos(drift)) * .04;
    float cloud = exp(-dot(p * vec2(.92,1.3), p * vec2(.92,1.3)) * 5.5);
    float center = exp(-r * r * 34.);
    float eddies = .73 + .15 * cos(coord.x * 19. + coord.y * 7. + drift)
      + .12 * cos(coord.x * 5. - coord.y * 13. - drift);
    vec3 dust = mix(galaxyEdge, galaxyCore, cloud);
    gl_FragColor = vec4(dust, (cloud * .10 * eddies + center * .12)
      * (1. - smoothstep(.52, 1., r)) * power);
  }
`

function CelestialLights({ motion, theme, reduced }: { motion: Motion; theme: SceneTheme; reduced: boolean }) {
  const comet = useRef<THREE.Group>(null)
  const floorMaterial = useRef<THREE.ShaderMaterial>(null)
  const cometMaterial = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({
    comet: { power: { value: 0 }, meteorTint: { value: theme.meteorColor }, glowTint: { value: theme.meteorTrailColor } },
    floor: { power: { value: 0 }, time: { value: 0 }, galaxyCore: { value: theme.galaxyParticleColors[0] }, galaxyEdge: { value: theme.galaxyParticleColors[2] } },
  }), [theme])
  useFrame((_, delta) => {
    const floor = floorMaterial.current?.uniforms
    if (!floor) return
    floor.time.value += reduced ? 0 : Math.min(delta, .05)
    const dim = 1 - motion.playback * .64
    const h = THREE.MathUtils.clamp(motion.comet, 0, 1)
    if (comet.current) {
      comet.current.visible = motion.spiral > .003
      if (comet.current.visible) comet.current.position.copy(spiralPoint(h))
    }
    if (cometMaterial.current) {
      cometMaterial.current.uniforms.power.value = motion.spiral
        * (1 - THREE.MathUtils.smoothstep(motion.comet, .94, 1.07))
    }
    floor.power.value = motion.base * dim
    floor.galaxyCore.value = theme.galaxyParticleColors[0]
    floor.galaxyEdge.value = theme.galaxyParticleColors[2]
    if (cometMaterial.current) {
      cometMaterial.current.uniforms.meteorTint.value = theme.meteorColor
      cometMaterial.current.uniforms.glowTint.value = theme.meteorTrailColor
    }
  })
  return <>
    <group ref={comet} visible={false}><Billboard>
      <mesh><planeGeometry args={[.88,.88]} />
        <shaderMaterial ref={cometMaterial} uniforms={uniforms.comet} vertexShader={planeVertex} fragmentShader={cometFragment}
          transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </Billboard></group>
    <mesh rotation-x={-Math.PI / 2} position-y={GALAXY_HEIGHT - .08}>
      <planeGeometry args={[10.6,10.6]} />
      <shaderMaterial ref={floorMaterial} uniforms={uniforms.floor} vertexShader={planeVertex} fragmentShader={floorFragment}
        transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  </>
}

function CameraRig({ motion, opening }: { motion: Motion; opening: boolean }) {
  const look = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }, dt) => {
    const aspect = size.width / Math.max(size.height, 1)
    const height = Math.max(9.55, 5.35 / aspect)
    const { lerp, damp, degToRad } = THREE.MathUtils
    const distance = height * lerp(.68, 1, motion.pullback) / (2 * Math.tan(degToRad(16)) * motion.zoom)
    const angle = lerp(.215, .105, motion.pullback) + motion.elevation
    look.y = lerp(GALAXY_HEIGHT - 1.17, 3.31, motion.pullback)
    const radius = distance * Math.cos(angle)
    const x = radius * Math.sin(motion.azimuth)
    const z = radius * Math.cos(motion.azimuth)
    const y = look.y + distance * Math.sin(angle)
    if (opening) camera.position.set(x, y, z)
    else {
      const delta = Math.min(dt, .08)
      camera.position.set(damp(camera.position.x, x, 14, delta),
        damp(camera.position.y, y, 14, delta), damp(camera.position.z, z, 14, delta))
    }
    camera.lookAt(look)
  }, -2)
  return null
}

function TreeTurntable({ motion, rotating, children }: {
  motion: Motion; rotating: boolean; children: ReactNode
}) {
  const group = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (rotating) motion.spin = (motion.spin + Math.min(delta, .05) * .137) % TAU
    if (group.current) group.current.rotation.y = motion.spin
  }, -1)
  return <group ref={group}>{children}</group>
}

export function Scene({ motion, theme, crystal, reduced, active, opening, rotating, children, onCamera }: {
  motion: Motion; theme: SceneTheme; crystal: boolean; reduced: boolean; active: boolean
  opening: boolean; rotating: boolean; children?: ReactNode; onCamera?: (camera: THREE.Camera) => void
}) {
  return <Canvas camera={{ position: [0,5.06,16.56], fov: 32, near: .1, far: 80 }}
    onCreated={({ camera }) => onCamera?.(camera)}
    dpr={[1, 1.65]} frameloop={active ? 'always' : 'never'} flat
    gl={{ alpha:true, antialias: true, powerPreference: 'high-performance' }}
    fallback={<p className="scene-fallback">此浏览器需要支持 WebGL 2 才能显示圣诞树。</p>}>
    <CameraRig motion={motion} opening={opening} />
    <Particles motion={motion} theme={theme} reduced={reduced} decorated />
    <CelestialLights motion={motion} theme={theme} reduced={reduced} />
    <TreeStar motion={motion} theme={theme} reduced={reduced} />
    <TreeTurntable motion={motion} rotating={rotating && !reduced}>
      <Garland motion={motion} theme={theme} reduced={reduced} />
      <Ornaments motion={motion} theme={theme} crystal={crystal} reduced={reduced} />
      {children}
    </TreeTurntable>
    <StarBloom />
  </Canvas>
}
