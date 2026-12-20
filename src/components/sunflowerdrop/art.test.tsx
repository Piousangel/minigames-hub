import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { Mat } from '@/lib/games/dusksling/engine'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))
// 정적 층이 모양을 계산한 횟수 = 그 층이 렌더된 횟수(층은 렌더할 때만 부른다)
vi.mock('./artShapes', async (importOriginal) => {
  const m = await importOriginal<typeof import('./artShapes')>()
  return { ...m, skyShapes: vi.fn(m.skyShapes), cloudShapes: vi.fn(m.cloudShapes), stageShapes: vi.fn(m.stageShapes) }
})
// 가까운 배경(카드 761 D8)도 같은 방식: 정원이 바뀔 때만
vi.mock('./decor', async (importOriginal) => {
  const m = await importOriginal<typeof import('./decor')>()
  return { ...m, decorShapes: vi.fn(m.decorShapes) }
})

import { ART_CSS, BlockSprite, SunflowerSprite, type SunStage } from './art'
import { BLOCK_LOOK, cloudShapes, skyShapes, stageShapes } from './artShapes'
import { decorShapes } from './decor'
import { SunflowerDrop } from './SunflowerDrop'
import { C } from './theme'

// 카드 761 D6 아트 패스 — '그럴듯하지만 틀린 그림'을 떨어뜨린다:
// ① 블록 종류가 색으로만 구분됨(색맹) ② 해바라기가 피기 전·핀 뒤에 거의 같음 ③ 평소 블록에 흰 사각형이 있어 맞음 번쩍임과 헷갈림
// ④ 하늘·땅·구름 턱 같은 정적 층이 점프 중 매 프레임 다시 그려짐(성능).

const MATS: Mat[] = ['petal', 'earth', 'clay']

function block(mat: Mat, flash = 0, w = 1, h = 1) {
  const { container } = render(
    <svg>
      <BlockSprite mat={mat} kind={w > 1 || h > 1 ? 'pillar' : 'block'} x={3} y={6} w={w} h={h} alpha={1} flash={flash} />
    </svg>,
  )
  return container.querySelector('[data-look]')!
}

/** 무늬 층의 생김새(요소 종류·개수) — 색을 빼고 남는 정보 */
const shapeOf = (el: Element) => {
  const p = el.querySelector('[data-pattern]')!
  return [...p.querySelectorAll('*')].map((n) => n.tagName).join(',')
}

describe('블록 그림: 재질 → 젤리·나무·돌, 색 말고 무늬·모양으로도 구분', () => {
  it('꽃잎 = 젤리(꽃 무늬), 흙 = 나무(나뭇결), 토분 = 돌(벽돌 줄눈)', () => {
    expect(MATS.map((m) => [BLOCK_LOOK[m].look, BLOCK_LOOK[m].pattern])).toEqual([
      ['jelly', 'flower'],
      ['wood', 'grain'],
      ['stone', 'brick'],
    ])
    for (const m of MATS) {
      const el = block(m)
      expect(el.getAttribute('data-look')).toBe(BLOCK_LOOK[m].look)
      expect(el.querySelector('[data-pattern]')?.getAttribute('data-pattern')).toBe(BLOCK_LOOK[m].pattern)
    }
  })

  it('어느 두 재질도 무늬 생김새와 모서리 둥글기가 다르다(흑백으로 봐도 구분)', () => {
    const shapes = MATS.map((m) => shapeOf(block(m)))
    const radii = MATS.map((m) => Number(block(m).querySelector('rect')!.getAttribute('rx')))
    expect(new Set(shapes).size).toBe(3)
    expect(new Set(radii).size).toBe(3)
    // 젤리는 둥글고 돌은 거의 각진다
    expect(radii[0]).toBeGreaterThan(radii[1])
    expect(radii[1]).toBeGreaterThan(radii[2])
  })

  it('외곽선·아랫면 두께·윗면 하이라이트 3겹이 있고, 평소엔 흰 사각형 0 — 맞을 때만 번쩍임 1개', () => {
    for (const m of MATS) {
      const rects = [...block(m).querySelectorAll(':scope > rect')]
      expect(rects).toHaveLength(3)
      expect(rects[0].getAttribute('stroke')).toBeTruthy()
      expect(rects[0].getAttribute('fill')).toBe(BLOCK_LOOK[m].deep)
      expect(rects[1].getAttribute('fill')).toBe(BLOCK_LOOK[m].fill)
      expect(rects[2].getAttribute('fill')).toBe(BLOCK_LOOK[m].light)
      expect(block(m).querySelectorAll('rect[fill="#fff"]')).toHaveLength(0)
      expect(block(m, 0.5).querySelectorAll('rect[fill="#fff"]')).toHaveLength(1)
    }
  })

  it('나무 기둥(세로 3칸)은 판자 이음이 세로, 블록은 가로', () => {
    const seams = (el: Element) => [...el.querySelectorAll('[data-pattern] > path')].slice(0, 2).map((p) => p.getAttribute('d') ?? '')
    expect(seams(block('earth', 0, 1, 3)).every((d) => /V/.test(d) && !/H/.test(d))).toBe(true)
    expect(seams(block('earth')).every((d) => /H/.test(d) && !/V/.test(d))).toBe(true)
  })
})

describe('해바라기: 피기 전(봉오리)과 핀 뒤가 분명히 다르다', () => {
  const sun = (stage: SunStage) => {
    const { container } = render(
      <svg>
        <SunflowerSprite x={10} top={6} stage={stage} alpha={1} />
      </svg>,
    )
    return container.querySelector('[data-kind="sun"]')!
  }

  it('봉오리: 꽃잎 9장 + 초록 꽃받침, 씨앗 원반 0 · 판정 표시 없음', () => {
    const el = sun('bud')
    expect(el.getAttribute('data-stage')).toBe('bud')
    expect(el.hasAttribute('data-verdict')).toBe(false)
    expect(el.querySelectorAll('.dfx-petal')).toHaveLength(5)
    expect(el.querySelectorAll('circle')).toHaveLength(0)
  })

  it('핀 뒤: 꽃잎 두 겹 24장, 씨앗 나선 무늬 원반, 줄기와 잎 두 장', () => {
    const el = sun('bloom')
    expect(el.getAttribute('data-verdict')).toBe('bloom')
    expect(el.querySelectorAll('.dfx-petal')).toHaveLength(12)
    const petals = [...el.querySelectorAll('path')].filter((p) => p.closest('g[stroke]') && p.getAttribute('fill'))
    expect(petals).toHaveLength(24)
    expect(el.querySelectorAll('circle').length).toBeGreaterThanOrEqual(14)
    // 잎 두 장(잎 색으로 채운 path) — 봉오리는 잎 한 장 + 꽃받침
    expect([...el.querySelectorAll('path')].filter((p) => p.getAttribute('fill') === C.leaf)).toHaveLength(2)
  })

  it('시듦: 바랜 꽃잎 한 겹(시듦 CSS가 칠할 dfx-petal), 줄기는 땅에 두고 머리만 숙인다(줄인 움직임 = 바로 35°, 움직임 켬 = 머리에 dfx-wilt)', () => {
    const el = sun('wilt')
    expect(el.getAttribute('data-verdict')).toBe('wilt')
    const head = el.querySelector('[data-part="head"]')!
    expect(head.querySelectorAll('.dfx-petal')).toHaveLength(10)
    expect(head.getAttribute('transform')).toMatch(/^rotate\(35 /)
    expect(el.hasAttribute('transform')).toBe(false)
    // 줄기(외곽선·줄기 두 path)는 머리 밖 — 돌지 않는다
    expect([...el.querySelectorAll(':scope > path')]).toHaveLength(2)
    const { container } = render(
      <svg>
        <SunflowerSprite x={10} top={6} stage="wilt" alpha={1} cls="dfx-wilt" />
      </svg>,
    )
    const moving = container.querySelector('[data-kind="sun"]')!
    expect(moving).not.toHaveClass('dfx-wilt')
    expect(moving.querySelector('[data-part="head"]')).toHaveClass('dfx-wilt')
    expect(moving.querySelector('[data-part="head"]')!.hasAttribute('transform')).toBe(false)
  })
})

describe('정적 층은 판이 바뀔 때만 그린다(매 프레임 다시 그리지 않음)', () => {
  const realMatchMedia = window.matchMedia
  beforeEach(() => {
    sendHit.mockClear()
    vi.mocked(skyShapes).mockClear()
    vi.mocked(cloudShapes).mockClear()
    vi.mocked(stageShapes).mockClear()
    vi.mocked(decorShapes).mockClear()
    // 움직임 켬 — 점프 동안 rAF마다 판이 다시 그려진다
    window.matchMedia = (query: string) =>
      ({ matches: false, media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
  })

  it('정원 1 점프(비행·맞음·밀림·떨어짐·핌 160프레임) 동안 하늘·구름·무대·가까운 배경 렌더 0회, 정원을 바꾸면 무대·가까운 배경만 1회', () => {
    const { container } = render(<SunflowerDrop />)
    const counts = () => [vi.mocked(skyShapes).mock.calls.length, vi.mocked(cloudShapes).mock.calls.length, vi.mocked(stageShapes).mock.calls.length, vi.mocked(decorShapes).mock.calls.length]
    expect(counts()).toEqual([1, 1, 1, 1])
    const pad = screen.getByTestId('drop-pad')
    pad.focus()
    for (let i = 0; i < 3; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
    fireEvent.keyDown(pad, { key: 'Enter' })
    for (let i = 0; i < 160; i++) act(() => void vi.advanceTimersByTime(16))
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump!')
    expect(container.querySelector('[data-kind="sun"]')).toHaveAttribute('data-stage', 'bloom')
    expect(counts()).toEqual([1, 1, 1, 1])
    fireEvent.click(screen.getByRole('button', { name: 'Garden 3: Tipping Pillar' }))
    expect(counts()).toEqual([1, 1, 2, 2])
    // 판 뒤 층은 판 SVG보다 먼저(뒤에) 있고, 판 SVG는 relative라 그 위에 그려진다. 가까운 배경은 구름 앞·판 뒤
    const layers = [...container.querySelectorAll('[data-layer="sky"], [data-layer="clouds"], [data-layer="decor"], [data-testid="drop-board"]')]
    expect(layers.map((e) => e.getAttribute('data-layer') ?? 'board')).toEqual(['sky', 'clouds', 'decor', 'board'])
    // 가까운 배경은 판과 같은 카메라(viewBox), 판정 없음(누를 수 없음)
    const decor = container.querySelector('[data-layer="decor"]')!
    expect(decor.getAttribute('viewBox')).toBe(screen.getByTestId('drop-board').getAttribute('viewBox'))
    expect(decor).toHaveClass('pointer-events-none')
    expect(decor.querySelectorAll('[data-decor="butterfly"] .sfa-flap').length).toBeGreaterThanOrEqual(4)
    expect(screen.getByTestId('drop-board')).toHaveClass('relative')
    // 움직임 켬이면 구름이 흐른다(합성기 transform 애니메이션)
    expect(container.querySelectorAll('[data-layer="clouds"] .sfa-drift')).toHaveLength(2)
  })

  it('줄인 움직임이면 구름은 멈춘 채(흐름 클래스 0)', () => {
    window.matchMedia = (query: string) =>
      ({ matches: query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
    const { container } = render(<SunflowerDrop />)
    expect(container.querySelectorAll('[data-layer="clouds"] svg')).toHaveLength(2)
    expect(container.querySelectorAll('.sfa-drift')).toHaveLength(0)
    // 나비 날갯짓·떠다님은 CSS로 멈춘다(그림·자리는 그대로)
    expect(ART_CSS).toMatch(/prefers-reduced-motion: reduce\)\{[^}]*\.sfa-bob[^}]*\.sfa-flap[^}]*animation:none/)
    expect(container.querySelectorAll('[data-layer="decor"] [data-decor="butterfly"]').length).toBeGreaterThanOrEqual(2)
  })
})
