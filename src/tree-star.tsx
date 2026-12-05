import { Billboard } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Motion } from './motion'
import { randomSequence, TAU, TREE_HEIGHT } from './particles'
import { STAR_BLOOM_LAYER } from './star-bloom'

const planeVertex = /* glsl */ `
  varying vec2 coord;
  void main() {
    coord = uv * 2. - 1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

const starFragment = /* glsl */ `
  varying vec2 coord;
  uniform float power, ignition;
  float cross2(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }

  float pointLength(float index, float angle) {
    if (mod(index, 2.) > .5) return .14;
    return mix(.65, .81, abs(sin(angle)));
  }

  void main() {
    float dist = length(coord);
    float theta = mod(atan(coord.y, coord.x) + 6.2831853, 6.2831853);
    float stepAngle = .78539816;
    float sector = floor(theta / stepAngle);
    float begin = sector * stepAngle;
    float end = begin + stepAngle;
    vec2 a = vec2(cos(begin), sin(begin)) * pointLength(sector, begin);
    vec2 b = vec2(cos(end), sin(end)) * pointLength(sector + 1., end);
    vec2 ray = vec2(cos(theta), sin(theta));
    float edge = cross2(a, b) / max(.0001, cross2(ray, b - a));
    float edgeDistance = edge - dist;
    float aa = max(fwidth(edgeDistance), .003);
    float mask = smoothstep(-aa, aa, edgeDistance);
    float fill = 1. - smoothstep(ignition * 1.20 - .11, ignition * 1.20 + .07, dist / edge);
    float face = smoothstep(.13, .87, fract(theta / stepAngle));
    face = mix(face, 1. - face, mod(sector, 2.));
    float goldRim = mask * exp(-abs(edgeDistance) * 99.) * 1.22 * fill;
    float center = exp(-dist * dist * 340.) * smoothstep(.01,.26,ignition);
    float core = exp(-dist * dist * 37.) * mask * fill;
    vec3 gold = vec3(1., .64, .23);
    vec3 warmWhite = vec3(1., .93, .72);
    vec3 surface = mix(gold, warmWhite, .25 + face * .62);
    vec3 emission = surface * mask * fill * (.68 + face * .39)
      + gold * goldRim + warmWhite * core * 1.22 + vec3(1., .98, .88) * center * 2.25;
    if (emission.r < .0005) discard;
    gl_FragColor = vec4(emission * power, min(1., emission.r * 4.));
  }
`

const airFragment = /* glsl */ `
  varying vec2 coord;
  uniform float power, flash, ignition;
  void main() {
    float r = length(coord);
    float theta = atan(coord.y, coord.x);
    float beams = pow(.5 + .5 * cos(theta * 4. + .17), 9.);
    float softBeams = pow(.5 + .5 * cos(theta * 7. - .35), 15.);
    float falloff = exp(-r * (5.6 - flash * 1.5)) * (1. - smoothstep(.63, 1., r));
    float light = falloff * (.25 + beams * .17 + softBeams * .047);
    float veil = exp(-dot(coord, coord) * 28.) * .12;
    vec2 ghost = (coord - vec2(.24, -.31)) * vec2(.80, 1.24);
    float haloDistance = (length(ghost) - .14) * 17.;
    float halo = exp(-haloDistance * haloDistance);
    float alpha = (light + veil + halo * (.009 + flash * .021)) * power
      * smoothstep(.08,.69,ignition);
    vec3 tint = mix(vec3(1.,.59,.21), vec3(1.,.87,.63), exp(-r * 2.5));
    gl_FragColor = vec4(tint, alpha);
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
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float fade = exp(-dot(p,p) * 5.5) * (1. - smoothstep(.71, 1., length(p)));
    gl_FragColor = vec4(mix(vec3(1., .73, .39), vec3(1., .97, .85), seed), intensity * fade);
  }
`

export function TreeStar({ motion, reduced, low }: { motion: Motion; reduced: boolean; low: boolean }) {
  const group = useRef<THREE.Group>(null)
  const emitter = useRef<THREE.Mesh>(null)
  const star = useRef<THREE.ShaderMaterial>(null)
  const air = useRef<THREE.ShaderMaterial>(null)
  const dust = useRef<THREE.ShaderMaterial>(null)
  const time = useRef(0)
  const uniforms = useMemo(() => ({
    star: { power: { value: 0 }, ignition: { value: 0 } },
    air: { power: { value: 0 }, flash: { value: 0 }, ignition: { value: 0 } },
    dust: { power: { value: 0 }, time: { value: 0 }, ignition: { value: 0 }, pixelRatio: { value: 1 } },
  }), [])
  const geometry = useMemo(() => {
    const random = randomSequence(19382)
    const positions: number[] = []
    const tails: number[] = []
    const grains = low ? 60 : 118
    const samples = low ? 2 : 3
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
  }, [low])

  useEffect(() => {
    emitter.current?.layers.enable(STAR_BLOOM_LAYER)
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(({ gl }, delta) => {
    time.current += reduced ? 0 : Math.min(delta, .05)
    const breath = reduced ? 1 : 1 + Math.sin(time.current * .93) * .105
    const dim = (1 - motion.playback * .39) * (1 - motion.spread * .13)
    const power = (motion.star * breath + motion.flash * 1.04) * dim
    if (group.current) {
      group.current.position.y = THREE.MathUtils.lerp(motion.starY, .2 + TREE_HEIGHT / 2, motion.spread)
      group.current.scale.setScalar(1 + motion.flash * .12)
    }
    if (star.current) {
      star.current.uniforms.power.value = power
      star.current.uniforms.ignition.value = THREE.MathUtils.smoothstep(motion.ignition, .30, .99)
    }
    if (air.current) {
      air.current.uniforms.power.value = power
      air.current.uniforms.flash.value = motion.flash
      air.current.uniforms.ignition.value = THREE.MathUtils.smoothstep(motion.ignition, .30, .99)
    }
    if (dust.current) {
      dust.current.uniforms.time.value = time.current
      dust.current.uniforms.power.value = reduced ? power * .66 : (.24 + power * .86) * dim
      dust.current.uniforms.ignition.value = motion.ignition
      dust.current.uniforms.pixelRatio.value = gl.getPixelRatio()
    }
  })

  return <group ref={group} position-y={.30}>
    <Billboard>
      <mesh>
        <planeGeometry args={[4.75,4.75]} />
        <shaderMaterial ref={air} uniforms={uniforms.air} vertexShader={planeVertex} fragmentShader={airFragment}
          transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh ref={emitter}>
        <planeGeometry args={[1.20,1.46]} />
        <shaderMaterial ref={star} uniforms={uniforms.star} vertexShader={planeVertex} fragmentShader={starFragment}
          transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </Billboard>
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial ref={dust} uniforms={uniforms.dust} vertexShader={dustVertex} fragmentShader={dustFragment}
        transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  </group>
}
