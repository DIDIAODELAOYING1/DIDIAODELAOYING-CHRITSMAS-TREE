import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { GALAXY_HEIGHT, type Motion } from './motion'
import type { SceneTheme } from './themes'

export const TAU = Math.PI * 2
export const TREE_HEIGHT = 5.26
export const treeRadius = (h: number) => 0.075 + 1.98 * Math.pow(1 - h, 0.86)

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const vertex = /* glsl */ `
  attribute vec3 origin;
  attribute vec3 scattered;
  attribute float swatch;
  attribute vec4 info;
  uniform float time, base, formation, reveal, spread, playback, spiral, comet, pixelRatio, spin, preview;
  uniform vec3 treeColors[5], galaxyColors[3], ambientTint, starTint, trailTint, ribbonTint;
  varying vec3 vTint;
  varying float vAlpha, vKind, vSeed;
  vec2 rotate2(vec2 v, float a) {
    return mat2(cos(a), -sin(a), sin(a), cos(a)) * v;
  }
  void main() {
    vec3 p = position;
    float kind = info.x;
    float size = info.y;
    float seed = info.z;
    float h = info.w;
    float alpha = 1.;
    int paletteIndex = int(swatch + .5);
    vTint = ambientTint;
    if (kind < 0.5 || (kind > 4.5 && kind < 5.5)) {
      float progress = smoothstep(h * .72, h * .72 + .275, formation);
      vec3 disk = origin;
      disk.xz = rotate2(disk.xz, time * .32 + 1.65 * progress);
      p = mix(disk, position, progress);
      float lift = sin(progress * 3.14159);
      p.xz = rotate2(p.xz, lift * (1.9 + seed * .8));
      p.y += lift * (.15 + seed * .4);
      p = mix(p, scattered, spread);
      p.xz = rotate2(p.xz, spread * sin(time * .23 + seed * 6.28) * .06);
      p.y += spread * sin(time * .46 + seed * 19.) * .18;
      alpha = mix(base * .49, .81, progress) * (.72 + .28 * sin(time * (1.9 + seed * 1.1) + seed * 63.));
      vec3 treeTint = treeColors[min(paletteIndex,4)];
      if (swatch > 4.5) treeTint = mix(ribbonTint, starTint, seed * .6);
      vTint = mix(mix(galaxyColors[2], galaxyColors[0], smoothstep(.1,.65,seed)), treeTint, progress);
      if (kind > 4.5) {
        alpha = smoothstep(.79,.99,progress) * (.61 + reveal * .33)
          * (.74 + .26 * sin(time * 2.8 + seed * 31.));
      }
    } else if (kind < 1.5) {
      vTint = galaxyColors[paletteIndex];
      p.xz = rotate2(p.xz, time * (.17 + .10 * (1. - h)));
      p.y += sin(time * .69 + seed * 16.) * .029;
      alpha = base * (.54 + .29 * sin(time * 1.5 + seed * 34.)) * mix(1., .78, formation);
    } else if (kind < 2.5) {
      vTint = mix(ambientTint, galaxyColors[paletteIndex], .65);
      p.x += sin(time * .12 + seed * 18.) * .25;
      p.y += cos(time * .19 + seed * 19.) * .19;
      alpha = (.32 + .42 * pow(.5 + .5 * sin(time * (0.8 + seed) + seed * 18.), 2.)) * (.20 + base * .8);
    } else if (kind < 3.5) {
      p.y = mod(p.y - time * (.21 + seed * .42 + h * .52), 12.) - 2.8;
      p.x += sin(time * (.31 + h * .56) + seed * 30.) * (.29 + h * .43);
      p.z += cos(time * .31 + seed * 13.) * .30;
      vTint = mix(vec3(.76,.84,1.), vec3(.98,.98,1.), seed);
      alpha = max(reveal, .66 * preview) * (.33 + .50 * seed) * (1. - .39 * h);
    } else if (kind < 4.5) {
      vTint = mix(trailTint, starTint, seed * .52);
      float remaining = comet - h;
      alpha = spiral * step(0., remaining) * exp(-remaining * 14.);
      p.xz += origin.xz * min(.28, max(0., remaining) * .8);
      p.y += origin.y * min(.28, max(0., remaining) * .8);
    } else {
      p = mix(position, scattered, spread);
      p.y += spread * sin(time * .8 + seed * 30.) * .22;
      float glint = pow(.5 + .5 * sin(time * 3.1 - h * 37.), 9.);
      alpha = smoothstep(0., .045, comet - h) * (.39 + reveal * .14 + glint * .38);
      vTint = mix(ribbonTint, starTint, glint * .53);
    }
    if (kind < .5 || kind > 4.5) p.xz = rotate2(p.xz, spin);
    vec4 view = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(size * (17.3 / max(3., -view.z)) * pixelRatio, 1., 78.);
    vAlpha = max(0., alpha) * (1. - playback * .61);
    vKind = kind;
    vSeed = seed;
  }
`

const fragment = /* glsl */ `
  varying vec3 vTint;
  varying float vAlpha, vKind, vSeed;
  void main() {
    vec2 uv = gl_PointCoord * 2. - 1.;
    float r = length(uv);
    if (r > 1. || vAlpha < .006) discard;
    float intensity = exp(-r * r * 5.8) * (1. - smoothstep(.72, 1., r));
    if (vKind > 4.5 && vKind < 5.5) intensity = intensity * .53 + exp(-r * r * 28.) * .74;
    if (vKind > 1.5 && vKind < 2.5 && vSeed > .97) {
      vec2 a = abs(uv);
      intensity += exp(-a.x * 35. - a.y * 4.) + exp(-a.y * 35. - a.x * 4.);
    }
    gl_FragColor = vec4(vTint, vAlpha * intensity);
  }
`

export function spiralPoint(height: number) {
  const a = height * TAU * 3.83 - .62
  const radius = treeRadius(height) * 1.065 + 0.038
  return new THREE.Vector3(Math.cos(a) * radius, 0.23 + TREE_HEIGHT * height, Math.sin(a) * radius)
}

function particlesGeometry(decorated: boolean) {
  const random = randomSequence(31955)
  const points: number[] = [], origins: number[] = [], bursts: number[] = []
  const swatches: number[] = [], data: number[] = []
  function add(p: number[], type: number, size: number, swatch: number, h = 0, from = p, to = p) {
    points.push(...p)
    origins.push(...from)
    bursts.push(...to)
    swatches.push(swatch)
    data.push(type, size, random(), h)
  }
  function disk(radius: number, h: number, arm: number) {
    const drift = arm * 1.87 + radius * .91
    const a = random() < .49 ? random() * TAU : drift + (random() - .5) * (1.85 + h)
    const depth = (random() - random()) * (.20 + h * .32)
    return [Math.cos(a) * radius, GALAXY_HEIGHT + depth, Math.sin(a) * radius * .88]
  }
  function burst(a: number, h: number) {
    const latitude = (random() - 0.5) * 2
    const radius = 2.0 + 2.65 * Math.pow(random(), 0.72)
    const angle = a + 0.72 + 1.5 * (h - 0.34)
    const width = Math.sqrt(1 - latitude * latitude * 0.64)
    return [Math.cos(angle) * radius * width, 2.57 + latitude * 2.22 + (h - 0.5) * 1.15,
      Math.sin(angle) * radius * width * 0.89]
  }
  for (let i = 0; i < 21100; i++) {
    const h = Math.pow(random(), 1.28)
    const a = random() * TAU
    const tier = (1 - (h * 10.5) % 1) ** 1.8
    const branch = Math.pow(.5 + .5 * Math.cos(a * (8 + Math.floor(h * 4)) - h * 80), 3)
    const r = treeRadius(h) * Math.pow(random(), .30) * (.77 + tier * .15 + branch * .24)
    const p = [Math.cos(a) * r, .18 + TREE_HEIGHT * h + tier * .046, Math.sin(a) * r]
    const bright = random()
    const swatch = bright > .965 ? 5 : i % 5
    const size = bright > .993 ? 4.25 + random() * 3.4 : 1.55 + random() * 2.32
    add(p, 0, size, swatch, h, disk(.12 + 3.93 * Math.pow(random(), 1.12), h, i % 4), burst(a, h))
  }
  for (let i = 0; i < 5400; i++) {
    const h = Math.pow(random(), 1.23)
    const p = disk(.09 + 4.46 * h, h, i % 4)
    const swatch = i % 11 < 7 ? 0 : i % 11 < 9 ? 2 : 1
    add(p, 1, random() > .989 ? 6 : 1.25 + random() * 1.9, swatch, h)
  }
  for (let i = 0; i < 1080; i++) {
    const seed = random()
    add([(random() - .5) * 35, (random() - .42) * 18, -3 - random() * 14], 2,
      seed > .998 ? 26 : seed > .98 ? 8 : 1.2 + seed * 4.25, i % 3)
  }
  for (let i = 0; i < 560; i++) {
    const h = random()
    const p = spiralPoint(h)
    const noise = [(random() - .5) * 2.3, (random() - .5) * .7, (random() - .5) * 2.3]
    p.addScaledVector(new THREE.Vector3(...noise), random() * .16)
    add(p.toArray(), 4, 2 + random() * 8, 0, h, noise)
  }
  if (decorated) {
    for (let i = 0; i < 1370; i++) {
      const depth = random()
      const near = depth > .88
      const z = near ? 4.7 + random() * 4.8 : -10.5 + depth * 17
      const focus = Math.pow(random(), 3.7)
      const size = near ? 2.35 + focus * 9.0 : 1.55 + focus * (2.1 + depth * 3.4)
      add([(random() - .5) * (near ? 16 : 30), random() * 12, z], 3,
        size, 0, depth)
    }
    for (let i = 0; i < 590; i++) {
      const h = .018 + Math.pow(random(), 1.38) * .95
      const a = random() * TAU
      const r = treeRadius(h) * (.78 + random() * .20)
      const p = [Math.cos(a) * r, .17 + TREE_HEIGHT * h, Math.sin(a) * r]
      add(p, 5, 3.8 + Math.pow(random(), 3) * 15, 5, h, p, burst(a, h))
    }
    for (let i = 0; i < 1250; i++) {
      const h = i / 1250
      const p = spiralPoint(h).toArray()
      add(p, 6, 1.9 + Math.pow(random(), 4) * 6.7, 0, h, p, burst(h * 20, h))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('origin', new THREE.Float32BufferAttribute(origins, 3))
  geometry.setAttribute('scattered', new THREE.Float32BufferAttribute(bursts, 3))
  geometry.setAttribute('swatch', new THREE.Float32BufferAttribute(swatches, 1))
  geometry.setAttribute('info', new THREE.Float32BufferAttribute(data, 4))
  return geometry
}

export function Particles({ motion, theme, reduced, decorated }: {
  motion: Motion; theme: SceneTheme; reduced: boolean; decorated: boolean
}) {
  const geometry = useMemo(() => particlesGeometry(decorated), [decorated])
  const material = useRef<THREE.ShaderMaterial>(null)
  const initialUniforms = useMemo(() => ({
    time: { value: 0 }, base: { value: 0 }, formation: { value: 0 },
    reveal: { value: 0 }, spread: { value: 0 }, playback: { value: 0 },
    spiral: { value: 0 }, comet: { value: 0 }, pixelRatio: { value: 1 }, spin: { value: 0 }, preview: { value: 0 },
    treeColors: { value: theme.treeParticleColors }, galaxyColors: { value: theme.galaxyParticleColors },
    ambientTint: { value: theme.ambientColor }, starTint: { value: theme.starColor },
    trailTint: { value: theme.meteorTrailColor }, ribbonTint: { value: theme.spiralColor },
  }), [theme])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ gl }, delta) => {
    const uniforms = material.current?.uniforms
    if (!uniforms) return
    uniforms.time.value += Math.min(delta, .05) * (reduced ? 0 : 1)
    uniforms.base.value = motion.base
    uniforms.formation.value = motion.formation
    uniforms.reveal.value = motion.reveal
    uniforms.spread.value = motion.spread
    uniforms.playback.value = motion.playback
    uniforms.spiral.value = motion.spiral
    uniforms.comet.value = motion.comet
    uniforms.pixelRatio.value = gl.getPixelRatio()
    uniforms.spin.value = motion.spin
    uniforms.preview.value = motion.preview
    uniforms.treeColors.value = theme.treeParticleColors
    uniforms.galaxyColors.value = theme.galaxyParticleColors
    uniforms.ambientTint.value = theme.ambientColor
    uniforms.starTint.value = theme.starColor
    uniforms.trailTint.value = theme.meteorTrailColor
    uniforms.ribbonTint.value = theme.spiralColor
  })
  return <points geometry={geometry} frustumCulled={false}>
    <shaderMaterial ref={material} uniforms={initialUniforms} vertexShader={vertex} fragmentShader={fragment}
      transparent depthWrite={false} blending={THREE.AdditiveBlending} />
  </points>
}
