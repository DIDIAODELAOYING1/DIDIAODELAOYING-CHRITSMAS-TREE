import gsap from 'gsap'
import { useLayoutEffect, useMemo, type RefObject } from 'react'
import { Color, LinearSRGBColorSpace } from 'three'

export type ThemeId = 'classic' | 'ice' | 'rose' | 'violet' | 'gold' | 'crimson'
type Hex = `#${string}`
type Palette = {
  treeParticleColors: readonly [Hex, Hex, Hex, Hex, Hex]
  galaxyParticleColors: readonly [Hex, Hex, Hex]
  starColor: Hex
  starGlowColor: Hex
  meteorColor: Hex
  meteorTrailColor: Hex
  spiralColor: Hex
  ornamentColors: readonly [Hex, Hex, Hex, Hex, Hex]
  ambientColor: Hex
  backgroundGlowColor: Hex
  typographyColor: Hex
  accentColor: Hex
}
export type ThemeConfig = Palette & { id: ThemeId; name: string }

export const themes: readonly ThemeConfig[] = [
  {
    id: 'classic', name: '经典圣诞',
    treeParticleColors: ['#1d7d60', '#318e69', '#43ad80', '#286451', '#69966a'],
    galaxyParticleColors: ['#dfa96b', '#e7c995', '#a3bde1'],
    starColor: '#ffe4aa', starGlowColor: '#e8b777', meteorColor: '#fff0bd', meteorTrailColor: '#e3ad68',
    spiralColor: '#eec786', ornamentColors: ['#ac4053', '#d79f54', '#f6e5ca', '#a63142', '#ddbc80'],
    ambientColor: '#9db9ad', backgroundGlowColor: '#1c4743', typographyColor: '#f6d7a5', accentColor: '#e8c181',
  },
  {
    id: 'ice', name: '冰雪奇缘',
    treeParticleColors: ['#397aa5', '#508fbd', '#77aed1', '#315b83', '#a2c7e2'],
    galaxyParticleColors: ['#86b8dc', '#dceaff', '#a1aeda'],
    starColor: '#e4f2ff', starGlowColor: '#94cffa', meteorColor: '#edf7ff', meteorTrailColor: '#89bce9',
    spiralColor: '#b6dbfa', ornamentColors: ['#bce3ff', '#a5bed4', '#f0f7ff', '#7398c9', '#d3e2f9'],
    ambientColor: '#a6c7ef', backgroundGlowColor: '#233b5c', typographyColor: '#d5eaff', accentColor: '#b2d8fa',
  },
  {
    id: 'rose', name: '玫瑰之梦',
    treeParticleColors: ['#954d6e', '#b76b87', '#cd869b', '#733c60', '#d99ba7'],
    galaxyParticleColors: ['#c27897', '#e8a9ad', '#b28cbe'],
    starColor: '#ffe2d9', starGlowColor: '#f0a2b3', meteorColor: '#fff0e5', meteorTrailColor: '#e5a4a8',
    spiralColor: '#f1b3b7', ornamentColors: ['#dc999f', '#e4b6a1', '#fff1e1', '#b8708b', '#e7c4b3'],
    ambientColor: '#dbadc4', backgroundGlowColor: '#572c47', typographyColor: '#ffd9d7', accentColor: '#efb4bb',
  },
  {
    id: 'violet', name: '紫色星河',
    treeParticleColors: ['#624392', '#7853ad', '#9b74c4', '#483478', '#aca0d7'],
    galaxyParticleColors: ['#927ab9', '#c7b5e6', '#9fabd7'],
    starColor: '#ede3ff', starGlowColor: '#af93ec', meteorColor: '#f9eeff', meteorTrailColor: '#a890dc',
    spiralColor: '#c3adef', ornamentColors: ['#9d83d0', '#d0b7ee', '#efe7ff', '#7560ac', '#b3bad9'],
    ambientColor: '#b5a6e3', backgroundGlowColor: '#392c69', typographyColor: '#e7d7ff', accentColor: '#c6aced',
  },
  {
    id: 'gold', name: '鎏金圣诞',
    treeParticleColors: ['#936739', '#b08249', '#c39b59', '#73532f', '#d5b477'],
    galaxyParticleColors: ['#c69255', '#ead09b', '#dfb47c'],
    starColor: '#fff0c3', starGlowColor: '#efb66b', meteorColor: '#fff4ce', meteorTrailColor: '#db9e53',
    spiralColor: '#f3cf86', ornamentColors: ['#bb8b4f', '#e4b76d', '#fff2cf', '#a96f40', '#efd49c'],
    ambientColor: '#e3c298', backgroundGlowColor: '#5b3c22', typographyColor: '#ffe2a9', accentColor: '#efc785',
  },
  {
    id: 'crimson', name: '绯红之夜',
    treeParticleColors: ['#8e4053', '#ae4c60', '#c76871', '#702d45', '#a75067'],
    galaxyParticleColors: ['#ab5961', '#e7a478', '#bd7b91'],
    starColor: '#ffe1b5', starGlowColor: '#ef826c', meteorColor: '#ffeaca', meteorTrailColor: '#dc796e',
    spiralColor: '#efad7f', ornamentColors: ['#ab354c', '#ce6666', '#f7d29c', '#882b45', '#d99362'],
    ambientColor: '#d7a0a2', backgroundGlowColor: '#5b2436', typographyColor: '#ffd4ad', accentColor: '#ee987c',
  },
]

export const defaultTheme = themes[0]
export const themeById = (id: string) => themes.find(theme => theme.id === id) ?? defaultTheme
const storageKey = 'winter-memories-theme'

export function readTheme() {
  try { return themeById(localStorage.getItem(storageKey) ?? '').id }
  catch { return defaultTheme.id }
}

export function storeTheme(id: ThemeId) {
  try { localStorage.setItem(storageKey, id) } catch { /* Session selection is still usable. */ }
}

type ColorValues = { [K in keyof Palette]: Palette[K] extends readonly Hex[] ? Color[] : Color }

function makeColors(theme: ThemeConfig): ColorValues {
  const { id: _id, name: _name, ...palette } = theme
  const rgb = (hex: Hex) => new Color(hex).convertLinearToSRGB()
  return Object.fromEntries(Object.entries(palette).map(([key, value]) =>
    [key, typeof value === 'string' ? rgb(value) : value.map(rgb)])) as ColorValues
}

export type SceneTheme = ColorValues & { revision: number }

const cssColor = (color: Color) => '#' + color.getHexString(LinearSRGBColorSpace)

export function useSceneTheme(theme: ThemeConfig, element: RefObject<HTMLElement | null>, reduced: boolean) {
  const scene = useMemo<SceneTheme>(() => ({ ...makeColors(theme), revision: 0 }), [])
  useLayoutEffect(() => {
    const target = makeColors(theme)
    const pairs: { color: Color; from: Color; to: Color }[] = []
    for (const key of Object.keys(target) as (keyof Palette)[]) {
      const from = scene[key]
      const to = target[key]
      if (Array.isArray(from) && Array.isArray(to)) {
        from.forEach((color, index) => pairs.push({ color, from: color.clone(), to: to[index] }))
      } else if (from instanceof Color && to instanceof Color) {
        pairs.push({ color: from, from: from.clone(), to })
      }
    }
    function paint(progress: number) {
      pairs.forEach(({ color, from, to }) => color.lerpColors(from, to, progress))
      scene.revision++
      const style = element.current?.style
      if (!style) return
      style.setProperty('--theme-accent', cssColor(scene.accentColor))
      style.setProperty('--theme-type', cssColor(scene.typographyColor))
      style.setProperty('--theme-back', cssColor(scene.backgroundGlowColor))
      style.setProperty('--theme-glow', cssColor(scene.starGlowColor))
    }
    if (reduced || pairs.every(pair => pair.from.equals(pair.to))) {
      paint(1)
      return
    }
    const fade = { progress: 0 }
    const tween = gsap.to(fade, { progress: 1, duration: .82, ease: 'sine.inOut', onUpdate: () => paint(fade.progress) })
    return () => { tween.kill() }
  }, [element, reduced, scene, theme])
  return scene
}
