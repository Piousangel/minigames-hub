import { describe, expect, it } from 'vitest'
import { CORAL_TEXT, CREAM, FB_CSS, INK, INK_DEEP, INK_SOFT, LEAF_TEXT, MATERIALS, NEON_ON_PAPER, PAPER, SOIL, SOIL_ALT } from './blockGardenArt'

// 카드 800 2차 그림 — 대비 하한(판 요소 ≥3:1, 글자 ≥4.5:1)과 '색만으로 가르지 않는다'를 값으로 고정한다.

function lum(hex: string): number {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
function hue(hex: string): number {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const mx = Math.max(r, g, b)
  const d = mx - Math.min(r, g, b)
  if (!d) return 0
  const raw = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (raw * 60 + 360) % 360
}

const ids = [1, 2, 3, 4, 5, 6, 7]

describe('대비 — 판 요소 ≥3:1', () => {
  it('재료 면은 흙 2톤 어느 칸 위에서도 3:1 이상(벽돌이 가장 낮은 3.31)', () => {
    for (const id of ids) {
      const m = MATERIALS[id]
      expect(contrast(m.base, SOIL), `${m.name}/흙`).toBeGreaterThanOrEqual(3)
      expect(contrast(m.base, SOIL_ALT), `${m.name}/흙 2`).toBeGreaterThanOrEqual(3)
    }
    expect(Math.min(...ids.map((id) => contrast(MATERIALS[id].base, SOIL_ALT)))).toBeCloseTo(3.31, 1)
  })
  it('재료끼리 맞닿아도 윤곽(ink-deep)이 3:1 이상으로 가른다', () => {
    for (const id of ids) expect(contrast(MATERIALS[id].base, INK_DEEP), MATERIALS[id].name).toBeGreaterThanOrEqual(3)
  })
  it('떨어질 자리(고스트) 크림 점선은 흙 위 3:1 이상', () => {
    expect(contrast(CREAM, SOIL)).toBeGreaterThanOrEqual(3)
    expect(contrast(CREAM, SOIL_ALT)).toBeGreaterThanOrEqual(3)
    expect(FB_CSS).toContain(`.fb-ghost{border:2px dashed ${CREAM}`)
  })
})

describe('대비 — 글자 ≥4.5:1', () => {
  it('옆 칸 라벨·숫자, 여러 줄 이름표, Blocked!, 패드 아이콘이 크림·종이 위 4.5:1 이상', () => {
    for (const [name, fg] of Object.entries({ INK, INK_SOFT, LEAF_TEXT, CORAL_TEXT })) {
      expect(contrast(fg, CREAM), `${name}/크림`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(fg, PAPER), `${name}/종이`).toBeGreaterThanOrEqual(4.5)
    }
    expect(FB_CSS).toContain(`.fb-stat{border:2px solid ${INK};background:${CREAM};color:${INK_SOFT}`)
    expect(FB_CSS).toContain(`.fb-stat-num{color:${LEAF_TEXT}}`)
    expect(FB_CSS).toContain(`.fb-blocked-label{background:${CREAM};color:${CORAL_TEXT}}`)
  })
  it('종이 판 위 공용 칸의 네온 글자색 대체도 모두 4.5:1 이상(fb-root에 실린다)', () => {
    for (const [k, v] of Object.entries(NEON_ON_PAPER)) {
      expect(contrast(v, CREAM), k).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v, PAPER), k).toBeGreaterThanOrEqual(4.5)
      expect(FB_CSS).toContain(`--neon-${k}:${v}`)
    }
    expect(Object.keys(NEON_ON_PAPER).sort()).toEqual(['amber', 'blue', 'cyan', 'green', 'lime', 'magenta', 'purple', 'red'])
  })
})

describe('공용 시작·멈춤 판이 짙은 흙 위에서도 읽힌다', () => {
  it('화단 안 시작·멈춤 판은 크림 90% — 흙 3톤 어디 위에서도 안내 글자(ink-soft) 4.5:1 이상, 다시 시작 숫자는 크림', () => {
    const mix = (fg: string, bg: string, t: number) => {
      const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
      const [a, b] = [p(fg), p(bg)]
      return `#${a.map((v, i) => Math.round(v * t + b[i] * (1 - t)).toString(16).padStart(2, '0')).join('')}`
    }
    expect(FB_CSS).toContain('.fb-bed [data-testid=gate-ready],.fb-bed [data-testid=gate-paused]{background-color:rgb(255 250 240/.9)}')
    for (const soil of [SOIL, SOIL_ALT, '#4a2e18']) expect(contrast(INK_SOFT, mix(PAPER, soil, 0.9)), soil).toBeGreaterThanOrEqual(4.5)
    expect(FB_CSS).toContain(`.fb-bed [data-testid=gate-countdown] span{color:${CREAM}}`)
  })
})

describe('조각 7종은 색만이 아니라 결·무늬로 갈린다', () => {
  it('재료 이름·면 빛·결 그림이 모두 서로 다르다', () => {
    expect(new Set(ids.map((id) => MATERIALS[id].name)).size).toBe(7)
    expect(new Set(ids.map((id) => MATERIALS[id].base)).size).toBe(7)
    const textures = ids.map((id) => FB_CSS.match(new RegExp(`\\.fb-m${id}\\{[^}]*background-image:(url\\([^)]+\\))`))?.[1])
    expect(textures.every(Boolean)).toBe(true)
    expect(new Set(textures).size).toBe(7)
  })
  it('일곱 조각이 무지개 일곱 색으로 갈리지 않는다 — 다섯 이상이 흙·나무 색상대(0~60°), 보라·자홍(250~330°)은 없다', () => {
    const hues = ids.map((id) => hue(MATERIALS[id].base))
    expect(hues.filter((h) => h <= 60).length).toBeGreaterThanOrEqual(5)
    expect(hues.some((h) => h >= 250 && h <= 330)).toBe(false)
  })
})

describe('층 없는 <style> 안의 자리 잡기', () => {
  it('지운 줄 재료 칸은 .fb-tile(relative) 뒤에 같은 층 규칙으로 absolute — Tailwind absolute(@layer)에 기대지 않는다', () => {
    const tile = FB_CSS.indexOf('.fb-tile{')
    const crumble = FB_CSS.indexOf('.fb-tile.fb-crumble{position:absolute;inset:0;display:block}')
    expect(tile).toBeGreaterThanOrEqual(0)
    expect(crumble).toBeGreaterThan(tile)
  })
})

describe('움직임 줄이기', () => {
  it('착지·떨림·막힘 연출 클래스가 prefers-reduced-motion에서 꺼진다', () => {
    const block = FB_CSS.slice(FB_CSS.indexOf('@media (prefers-reduced-motion:reduce)'))
    for (const c of ['fb-land-a', 'fb-land-b', 'fb-slam-a', 'fb-slam-b', 'fb-nudge-a', 'fb-nudge-b', 'fb-blocked-in']) {
      expect(block, c).toContain(`.${c}`)
    }
  })
})
