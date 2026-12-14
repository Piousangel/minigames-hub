import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAL } from './draw'

// 카드 #680 아트·성능 기준: 색은 garden 토큰 값만, 캔버스 흐림 그림자·필터 0, DPR 상한 2, touch-action none.
const css = readFileSync(join(__dirname, '../../app/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const gardenHex = new Set((css.match(/--garden-[a-z0-9-]+:[^;]+;/g) ?? []).flatMap((d) => d.match(/#[0-9a-f]{6}\b/gi) ?? []).map((h) => h.toLowerCase()))
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const draw = strip(readFileSync(join(__dirname, 'draw.ts'), 'utf8'))
const view = strip(readFileSync(join(__dirname, 'MossIsle.tsx'), 'utf8'))

describe('Moss Isle 아트·성능 규칙', () => {
  it('팔레트의 모든 색이 globals.css garden 토큰 값이다', () => {
    expect(gardenHex.size).toBeGreaterThan(15)
    for (const [k, v] of Object.entries(PAL)) expect(gardenHex.has(v.toLowerCase()), `${k} ${v}`).toBe(true)
  })

  it('팔레트 밖 색 문자열 0(그림 = PAL, 화면 = var(--garden-*))', () => {
    const body = draw.slice(draw.indexOf('} as const'))
    expect(body.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([])
    expect(view.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([])
  })

  it('캔버스 흐림 그림자·필터 0, DPR 상한 2, touch-action none', () => {
    for (const src of [draw, view]) {
      expect(src).not.toMatch(/shadowBlur|shadowColor|\.filter\s*=|ctx\.filter/)
    }
    expect(view).toMatch(/const DPR_MAX = 2\b/)
    expect(view).toMatch(/touchAction: 'none'/)
  })
})
