import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

export const STAR_BLOOM_LAYER = 1

const vertex = /* glsl */ `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`

const fragment = /* glsl */ `
  varying vec2 coord;
  uniform sampler2D glowMap;
  void main() {
    vec3 bloom = max(texture2D(glowMap, coord).rgb, vec3(0.));
    vec3 color = 1. - exp(-bloom * .78);
    float opacity = clamp(max(color.r, max(color.g, color.b)) * .80, 0., .78);
    gl_FragColor = vec4(color, opacity);
  }
`

export function StarBloom({ low }: { low: boolean }) {
  const gl = useThree(state => state.gl)
  const width = useThree(state => state.size.width)
  const height = useThree(state => state.size.height)
  const resources = useMemo(() => {
    if (!gl.extensions.has('EXT_color_buffer_float')) return null
    const source = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
    const pass = new UnrealBloomPass(new THREE.Vector2(1, 1), 1.08, .72, .56)
    const material = new THREE.ShaderMaterial({
      uniforms: { glowMap: { value: pass.renderTargetsHorizontal[0].texture } },
      vertexShader: vertex, fragmentShader: fragment, transparent: true,
      depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    })
    return { source, pass, material }
  }, [gl])

  useEffect(() => {
    if (!resources || !width || !height) return
    const scale = Math.min(low ? .65 : .88, (low ? 610 : 1050) / Math.max(width, height))
    const w = Math.max(1, Math.round(width * scale))
    const h = Math.max(1, Math.round(height * scale))
    resources.source.setSize(w, h)
    resources.pass.setSize(w, h)
  }, [resources, width, height, low])

  useEffect(() => () => {
    if (!resources) return
    resources.pass.dispose()
    resources.source.dispose()
    resources.material.dispose()
  }, [resources])

  useFrame(({ camera, scene }, delta) => {
    if (!resources || resources.source.width < 2) {
      gl.render(scene, camera)
      return
    }
    const { source, pass } = resources
    const mask = camera.layers.mask
    const target = gl.getRenderTarget()

    // Render only the star into HDR. The regular scene keeps its original colors and transparent canvas.
    camera.layers.set(STAR_BLOOM_LAYER)
    gl.setRenderTarget(source)
    gl.render(scene, camera)
    pass.render(gl, source, source, delta, false)

    camera.layers.mask = mask
    gl.setRenderTarget(target)
    gl.render(scene, camera)
  }, 1)

  if (!resources) return null
  // Order the glow behind the enlarged photo while leaving it over the tree.
  return <mesh renderOrder={8} frustumCulled={false}>
    <planeGeometry args={[2,2]} />
    <primitive attach="material" object={resources.material} />
  </mesh>
}
