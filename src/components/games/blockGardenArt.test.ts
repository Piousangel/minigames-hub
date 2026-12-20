import { describe, expect, it } from 'vitest'
import { CORAL_TEXT, CREAM, FB_CSS, INK, INK_DEEP, INK_SOFT, LEAF_TEXT, MATERIALS, NEON_ON_PAPER, PAPER, SOIL, SOIL_ALT, SOIL_GAP } from './blockGardenArt'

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
function hsl(hex: string): { h: number; s: number } {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const d = mx - mn
  if (!d) return { h: 0, s: 0 }
  const raw = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: (raw * 60 + 360) % 360, s: d / (1 - Math.abs(mx + mn - 1)) }
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))
/** CIE Lab(D65) 거리(ΔE76) — 같은 밝기 층 안의 재료가 색으로 충분히 갈리는지 본다 */
function lab(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883].map(f)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const deltaE = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]))

const ids = [1, 2, 3, 4, 5, 6, 7]

describe('대비 — 판 요소 ≥3:1', () => {
  it('재료 면은 흙 2톤·다음 조각 흙판 어느 위에서도 3:1 이상(벽돌이 가장 낮은 3.07)', () => {
    for (const id of ids) {
      const m = MATERIALS[id]
      expect(contrast(m.base, SOIL), `${m.name}/흙`).toBeGreaterThanOrEqual(3)
      expect(contrast(m.base, SOIL_ALT), `${m.name}/흙 2`).toBeGreaterThanOrEqual(3)
    }
    expect(Math.min(...ids.flatMap((id) => [SOIL, SOIL_ALT].map((s) => contrast(MATERIALS[id].base, s))))).toBeCloseTo(3.07, 1)
    expect(FB_CSS).toContain(`.fb-patch{background:${SOIL};`)
  })
  it('흙 화단은 예전 화단 빛(밝은 갈색) 이상으로 밝다 — 짙은 회갈색으로 돌아가지 않는다', () => {
    for (const s of [SOIL, SOIL_ALT, SOIL_GAP]) expect(lum(s), s).toBeGreaterThanOrEqual(lum('#7a4c29') - 1e-9)
    expect(lum(SOIL)).toBeGreaterThanOrEqual(lum('#8d5c32') - 1e-9)
  })
  it('조각 경계: 맞닿은 다른 조각 사이 윤곽(ink-deep)은 재료 면과 7:1 이상', () => {
    for (const id of ids) expect(contrast(MATERIALS[id].base, INK_DEEP), MATERIALS[id].name).toBeGreaterThanOrEqual(7)
    expect(FB_CSS).toContain(`.fb-tile{--fb-hi:rgb(255 250 235/.55);--fb-lip:rgb(58 36 16/.38);position:relative;border:2px solid ${INK_DEEP}`)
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
    for (const soil of [SOIL, SOIL_ALT, SOIL_GAP]) expect(contrast(INK_SOFT, mix(PAPER, soil, 0.9)), soil).toBeGreaterThanOrEqual(4.5)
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
  it('재료 색은 밝기 두 층으로 벌어진다 — 층이 다르면 명도비 1.5 이상(21쌍 중 12쌍), 같은 층은 색차 ΔE76 34 이상', () => {
    const light = ids.filter((id) => lum(MATERIALS[id].base) >= 0.8)
    const mid = ids.filter((id) => lum(MATERIALS[id].base) < 0.8)
    expect(light).toEqual([1, 2, 6])
    for (const a of light) for (const b of mid) expect(contrast(MATERIALS[a].base, MATERIALS[b].base), `${a}-${b}`).toBeGreaterThanOrEqual(1.5)
    for (const tier of [light, mid])
      for (const a of tier) for (const b of tier) if (a < b) expect(deltaE(MATERIALS[a].base, MATERIALS[b].base), `${a}-${b}`).toBeGreaterThanOrEqual(34)
  })
  it('채도가 있다 — 크림 자작 한 종을 빼면 모두 채도 50% 이상(저채도 회색·베이지로 돌아가지 않는다)', () => {
    for (const id of [2, 3, 4, 5, 6, 7]) expect(hsl(MATERIALS[id].base).s, MATERIALS[id].name).toBeGreaterThanOrEqual(0.5)
  })
  it('조각↔색 배정이 널리 알려진 표준 배정, 이 게임 예전(카드 339) 꽃 배정과 한 조각도 겹치지 않는다(색상 45° 이상)', () => {
    // 조각 id 1..7 = I·O·T·S·Z·J·L. 표준 배정: 하늘·노랑·보라·초록·빨강·파랑·주황. 예전 꽃: 아래 값.
    const standard: Record<number, number> = { 1: 185, 2: 55, 3: 285, 4: 120, 5: 0, 6: 230, 7: 30 }
    const before: Record<number, string> = { 1: '#5ea8ec', 2: '#ffe25a', 3: '#b08ae6', 4: '#7cc75c', 5: '#e8402e', 6: '#ff9fc6', 7: '#ff8f3a' }
    for (const id of ids) {
      const [, a, b] = lab(MATERIALS[id].base)
      if (Math.hypot(a, b) < 8) continue // 크림(채도 거의 0)은 어떤 색상 배정과도 다르다 — 자작 한 종
      const c = hsl(MATERIALS[id].base)
      expect(hueGap(c.h, standard[id]), `${MATERIALS[id].name}/표준`).toBeGreaterThanOrEqual(45)
      expect(hueGap(c.h, hsl(before[id]).h), `${MATERIALS[id].name}/예전`).toBeGreaterThanOrEqual(45)
    }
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

describe('움직임 줄이기·판 눌림·작은 글자(카드 800)', () => {
  it('착지·떨림·판 2px 눌림·막힘 연출 클래스가 prefers-reduced-motion에서 꺼진다', () => {
    const block = FB_CSS.slice(FB_CSS.indexOf('@media (prefers-reduced-motion:reduce)'))
    for (const c of [
      'fb-land-a',
      'fb-land-b',
      'fb-slam-a',
      'fb-slam-b',
      'fb-nudge-a',
      'fb-nudge-b',
      'fb-press-a::before',
      'fb-press-b::before',
      'fb-press-a .fb-vines',
      'fb-press-b .fb-vines',
      'fb-blocked-in',
    ]) {
      expect(block, c).toContain(`.${c}`)
    }
  })
  it('내려찍기 판 2px 눌림·넓은 화면(1024+) 판 폭·13px 하한 규칙이 실린다', () => {
    expect(FB_CSS).toContain('translateY(2px)')
    expect(FB_CSS).toContain('calc(50svh - 128px)')
    expect(FB_CSS).toContain('font-size:13px')
  })
})
