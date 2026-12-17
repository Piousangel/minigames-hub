/**
 * Sprout Sums 상태 시각 문법 1장(D-1203-02 2) — 화분의 모든 상태를 '색 + 모양' 이중 부호로 여기 한 곳에서 정한다.
 * 화면은 potVisual(state)만 보고 그린다. 색만으로 구별하지 않는다(모양 = 배지 기호·들어 올림·흐림·그림).
 *
 * | 상태 | 그림 | 테두리 | 모양 부호 | 뜻 |
 * |---|---|---|---|---|
 * | idle | 기본 화분 | — | — | 아직 안 고름 |
 * | reachable | 기본 화분 | 크림 가는 선 | — | 고른 화분과 맞닿아 이어 고를 수 있음 |
 * | faded | 기본 화분(흐림) | — | 흐림 | 지금 고른 화분과 맞닿지 않음 |
 * | picked | 기본 화분(들어 올림) | 금색 + 잉크 | 숫자 배지 1·2·3(물 순서) | 고르는 중 |
 * | right | 찾음 화분 | 초록 | ✓ 배지 | 방금 맞힘 |
 * | wrong | 기본 화분(회색) | 벽돌색 | ✕ 배지 | 방금 틀림(잠깐, 화분은 다시 쓸 수 있음) |
 * | found | 찾음 화분(새싹) | — | 새싹 | 찾은 덩굴에 든 화분 |
 * | missed | 기본 화분 | 잉크 | 글자 배지 A·B·C(흰 글자) | 끝난 판에서 놓친 덩굴(한 번에 하나) |
 * | bloom | 찾음 화분 + 핀 꽃 | — | 꽃 | 이긴 판에서 찾은 덩굴에 든 화분(카드 771) |
 * | dry | 마른 화분 | — | 마른 흙·회색 화분 | 진 판에서 찾지 못한 화분(카드 771) |
 * 놓친 덩굴은 정답·오답 색을 쓰지 않는다 — 잉크 물길 + 흰 글자 배지(같은 계열 색 혼동 제거).
 */

export type VisualState = 'idle' | 'reachable' | 'faded' | 'picked' | 'right' | 'wrong' | 'found' | 'missed' | 'bloom' | 'dry'

export const TOKENS = {
  ink: '#3a2410',
  gold: '#e0a43a',
  cream: '#fff4dc',
  leaf: '#3f7d30',
  brick: '#b5452b',
} as const

export interface PotLook {
  sprite: 'sprout-pot-base' | 'sprout-pot-found' | 'sprout-pot-dry'
  /** 화분 위에 핀 꽃(sprout-bloom) */
  flower: boolean
  ring: { color: string; width: number } | null
  /** 바깥 잉크 보조선(금색이 테라코타 위에서 묻히지 않게) */
  outer: boolean
  gray: boolean
  faded: boolean
  lift: boolean
  badge: { shape: 'number' | 'check' | 'cross' | 'letter'; bg: string; fg: string } | null
}

export function potVisual(state: VisualState): PotLook {
  const base: PotLook = { sprite: 'sprout-pot-base', flower: false, ring: null, outer: false, gray: false, faded: false, lift: false, badge: null }
  switch (state) {
    case 'idle':
      return base
    case 'reachable':
      return { ...base, ring: { color: TOKENS.cream, width: 2 } }
    case 'faded':
      return { ...base, faded: true }
    case 'picked':
      return { ...base, ring: { color: TOKENS.gold, width: 3 }, outer: true, lift: true, badge: { shape: 'number', bg: TOKENS.ink, fg: '#ffffff' } }
    case 'right':
      return { ...base, sprite: 'sprout-pot-found', ring: { color: TOKENS.leaf, width: 3 }, badge: { shape: 'check', bg: TOKENS.leaf, fg: '#ffffff' } }
    case 'wrong':
      return { ...base, ring: { color: TOKENS.brick, width: 3 }, gray: true, badge: { shape: 'cross', bg: TOKENS.brick, fg: '#ffffff' } }
    case 'found':
      return { ...base, sprite: 'sprout-pot-found' }
    case 'missed':
      return { ...base, ring: { color: TOKENS.ink, width: 3 }, badge: { shape: 'letter', bg: TOKENS.ink, fg: '#ffffff' } }
    case 'bloom':
      return { ...base, sprite: 'sprout-pot-found', flower: true }
    case 'dry':
      return { ...base, sprite: 'sprout-pot-dry' }
  }
}

/** 물길(덩굴 선) 색: 고르는 중 금색 · 맞힘 초록 · 틀림 벽돌 · 놓친 덩굴 잉크. */
export function pathColor(state: 'picked' | 'right' | 'wrong' | 'missed'): string {
  return state === 'picked' ? TOKENS.gold : state === 'right' ? TOKENS.leaf : state === 'wrong' ? TOKENS.brick : TOKENS.ink
}

export const ALL_STATES: readonly VisualState[] = ['idle', 'reachable', 'faded', 'picked', 'right', 'wrong', 'found', 'missed', 'bloom', 'dry']
