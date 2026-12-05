import { Billboard } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Motion } from './motion'
import type { SceneTheme } from './themes'
import { randomSequence, TAU, TREE_HEIGHT } from './particles'
import { STAR_BLOOM_LAYER } from './star-bloom'

const planeVertex = /* glsl */ `
  varying vec2 coord;
  void main() {
    coord = uv * 2. - 1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

const starVertex = /* glsl */ `
  attribute float rim;
  varying vec3 facetNormal;
  varying vec3 localPoint;
  varying float borderEdge;
  void main() {
    localPoint = position;
    facetNormal = normalize(normalMatrix * normal);
    borderEdge = rim;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`
const starFragment = /* glsl */ `
  uniform float power, ignition, flash;
  uniform vec3 bodyTint, glowTint;
  varying vec3 facetNormal;
  varying vec3 localPoint;
  varying float borderEdge;
  void main() {
    float r = length(localPoint.xy);
    if (r > ignition * 1.08) discard;
    vec3 normal = normalize(facetNormal);
    float key = max(.0, dot(normal, normalize(vec3(-.43,.60,.59))));
    float reflected = max(.0, dot(normal, normalize(vec3(.61,-.40,.67))));
    float outline = pow(clamp(borderEdge, 0., 1.), 21.);
    float core = exp(-r * r * 10.);
    vec3 ivory = vec3(1.,.97,.90);
    vec3 deep = mix(bodyTint * .24, glowTint * .32, .36);
    vec3 face = mix(deep, bodyTint * .89, pow(key, 1.65)) + glowTint * reflected * .18;
    vec3 emission = face + glowTint * outline * .48 + mix(bodyTint, ivory, .65) * core * (.64 + flash * .61);
    gl_FragColor = vec4(emission * power, 1.);
  }
`

function facetedStarGeometry() {
  const positions: number[] = []
  const edges: number[] = []
  const outline = Array.from({ length: 10 }, (_, index) => {
    const angle = Math.PI / 2 + index * TAU / 10
    const radius = index % 2 ? .44 : 1
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0]
  })
  const front = [0, 0, .36]
  const back = [0, 0, -.26]
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    positions.push(...front, ...a, ...b, ...back, ...b, ...a)
    edges.push(0, 1, 1, 0, 1, 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('rim', new THREE.Float32BufferAttribute(edges, 1))
  geometry.computeVertexNormals()
  return geometry
}

const airFragment = /* glsl */ `
  varying vec2 coord;
  uniform float power, flash, ignition;
  uniform vec3 tint;
  void main() {
    float r = length(coord);
    float theta = atan(coord.y, coord.x);
    float beams = pow(.5 + .5 * cos(theta * 5. + .17), 9.);
    float softBeams = pow(.5 + .5 * cos(theta * 7. - .35), 15.);
    float falloff = exp(-r * (5.6 - flash * 1.5)) * (1. - smoothstep(.63, 1., r));
    float light = falloff * (.25 + beams * .17 + softBeams * .047);
    float veil = exp(-dot(coord, coord) * 28.) * .12;
    vec2 ghost = (coord - vec2(.24, -.31)) * vec2(.80, 1.24);
    float haloDistance = (length(ghost) - .14) * 17.;
    float halo = exp(-haloDistance * haloDistance);
    float alpha = (light + veil + halo * (.009 + flash * .021)) * power
      * smoothstep(.08,.69,ignition);
    vec3 lightTint = mix(tint, vec3(1.,.97,.91), exp(-r * 3.) * .35);
    gl_FragColor = vec4(lightTint, alpha);
  }
`

const dustVertex = /* glsl */ `
  attribute float tail;
  uniform float time, ignition, power, pixelRatio;
  varying float intensity, seed;
  void main() {
    seed = position.z;
    float pull = smoothstep(.045 + seed * .17 + tail * .11,
      .58 + seed * .22 + tail * .12, ignition);
    float angle = position.x + pull * 2.85 + time * (.32 + seed * .54) - tail * .12;
    float radius = mix(position.y, .048 + seed * .068, pull);
    float height = sin(angle * 1.27 + seed * 6.28) * .25 + seed * .63 - .08;
    vec3 gathering = vec3(cos(angle) * radius, height * radius, sin(angle) * radius * .46);
    float settled = step(.90, seed) * (1. - step(.01, tail)) * smoothstep(.79, 1., ignition);
    float phase = angle * .8;
    vec3 drifting = vec3(cos(phase) * (.35 + seed * .63),
      sin(phase) * .43 + sin(time + seed * 13.) * .07, sin(phase) * .35);
    vec3 p = mix(gathering, drifting, settled);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    float size = (2.8 + seed * 4.25) * mix(1., .59, tail);
    gl_PointSize = clamp(size * pixelRatio * 15. / max(3., -mv.z), 1., 13.);
    float flicker = .67 + .33 * pow(.5 + .5 * cos(time * 2.4 + seed * 47.), 3.);
    float incoming = (1. - smoothstep(.77, 1., pull)) * mix(.94, .19, tail);
    intensity = flicker * power * (incoming + settled * .42);
  }
`

const dustFragment = /* glsl */ `
  varying float intensity, seed;
  uniform vec3 tint;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float fade = exp(-dot(p,p) * 5.5) * (1. - smoothstep(.71, 1., length(p)));
    gl_FragColor = vec4(mix(tint, vec3(1., .97, .94), seed * .63), intensity * fade);
  }
`

export function TreeStar({ motion, theme, reduced }: { motion: Motion; theme: SceneTheme; reduced: boolean }) {
  const group = useRef<THREE.Group>(null)
  const emitter = useRef<THREE.Mesh>(null)
  const shape = useMemo(facetedStarGeometry, [])
  const star = useRef<THREE.ShaderMaterial>(null)
  const air = useRef<THREE.ShaderMaterial>(null)
  const dust = useRef<THREE.ShaderMaterial>(null)
  const time = useRef(0)
  const rotationTime = useRef(0)
  const uniforms = useMemo(() => ({
    star: { power: { value: 0 }, ignition: { value: 0 }, flash: { value: 0 }, bodyTint: { value: theme.starColor }, glowTint: { value: theme.starGlowColor } },
    air: { power: { value: 0 }, flash: { value: 0 }, ignition: { value: 0 }, tint: { value: theme.starGlowColor } },
    dust: { power: { value: 0 }, time: { value: 0 }, ignition: { value: 0 }, pixelRatio: { value: 1 }, tint: { value: theme.starGlowColor } },
  }), [theme])
  const geometry = useMemo(() => {
    const random = randomSequence(19382)
    const positions: number[] = []
    const tails: number[] = []
    const grains = 118
    const samples = 3
    for (let particle = 0; particle < grains; particle++) {
      const angle = random() * TAU
      const radius = .56 + random() * 1.53
      const seed = random()
      for (let sample = 0; sample < samples; sample++) {
        positions.push(angle, radius, seed)
        tails.push(sample / (samples - 1))
      }
    }
    const result = new THREE.BufferGeometry()
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    result.setAttribute('tail', new THREE.Float32BufferAttribute(tails, 1))
    return result
  }, [])

  useEffect(() => {
    emitter.current?.layers.enable(STAR_BLOOM_LAYER)
  }, [])
  useEffect(() => () => { geometry.dispose(); shape.dispose() }, [geometry, shape])

  useFrame(({ gl }, delta) => {
    const elapsed = reduced ? 0 : Math.min(delta, .05)
    time.current += elapsed
    if (!motion.holdStar) rotationTime.current += elapsed
    const breath = reduced ? 1 : 1 + Math.sin(time.current * .93) * .105
    const dim = (1 - motion.playback * .39) * (1 - motion.spread * .13)
    const power = (motion.star * breath + motion.flash * 1.04) * dim
    if (group.current) {
      group.current.position.y = THREE.MathUtils.lerp(motion.starY, .2 + TREE_HEIGHT / 2, motion.spread)
      group.current.scale.setScalar(THREE.MathUtils.lerp(.44, .84, motion.preview) * (1 + Math.min(1, motion.flash) * .10))
    }
    if (star.current) {
      star.current.uniforms.power.value = power
      star.current.uniforms.ignition.value = motion.ignition
      star.current.uniforms.flash.value = motion.flash
      star.current.uniforms.bodyTint.value = theme.starColor
      star.current.uniforms.glowTint.value = theme.starGlowColor
    }
    if (emitter.current) {
      emitter.current.rotation.y = reduced ? .22 : Math.sin(rotationTime.current * .67) * (.28 + motion.preview * .19)
      emitter.current.rotation.x = -.13
      emitter.current.rotation.z = reduced ? 0 : Math.sin(rotationTime.current * .54) * .042
    }
    if (air.current) {
      air.current.uniforms.power.value = power
      air.current.uniforms.flash.value = motion.flash
      air.current.uniforms.ignition.value = motion.ignition
      air.current.uniforms.tint.value = theme.starGlowColor
    }
    if (dust.current) {
      dust.current.uniforms.time.value = time.current
      dust.current.uniforms.power.value = reduced ? power * .66 : (.24 + power * .86) * dim
      dust.current.uniforms.ignition.value = motion.ignition
      dust.current.uniforms.pixelRatio.value = gl.getPixelRatio()
      dust.current.uniforms.tint.value = theme.starGlowColor
    }
  })

  return <group ref={group} position-y={.30}>
    <Billboard>
      <mesh>
        <planeGeometry args={[4.75,4.75]} />
        <shaderMaterial ref={air} uniforms={uniforms.air} vertexShader={planeVertex} fragmentShader={airFragment}
          transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh ref={emitter} geometry={shape}>
        <shaderMaterial ref={star} uniforms={uniforms.star} vertexShader={starVertex} fragmentShader={starFragment} toneMapped={false} />
      </mesh>
    </Billboard>
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial ref={dust} uniforms={uniforms.dust} vertexShader={dustVertex} fragmentShader={dustFragment}
        transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  </group>
}
