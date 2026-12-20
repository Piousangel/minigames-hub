import { describe, expect, it } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import { SYMBOL_BOUNDARY_UNITS, createGame, reduce } from '@/lib/games/morse-relay/engine'
import {
  MAX_RIBBON_STAMPS,
  appendRibbonStamp,
  isDashZone,
  keyStatusLabel,
  letterPitch,
  nextLetterChain,
  resultGoalNote,
  type RibbonStamp,
} from './morseFeel'

// 카드 824 2차: 순수 손맛 함수(점/대시 경계, 글자 이어 맞춤 음, 종이 리본 도장 상한, 결과 목표 문구).

describe('Morse Relay 2차 순수 손맛 함수(카드 824)', () => {
  it('isDashZone: 속도 맞춤 전(unitMs=null)은 false, SYMBOL_BOUNDARY_UNITS*unitMs 초과부터 true', () => {
    expect(isDashZone(500, null)).toBe(false)
    const unit = 120
    const boundary = SYMBOL_BOUNDARY_UNITS * unit
    expect(isDashZone(boundary - 1, unit)).toBe(false)
    expect(isDashZone(boundary, unit)).toBe(false)
    expect(isDashZone(boundary + 1, unit)).toBe(true)
  })

  it('nextLetterChain + letterPitch: 바른 글자마다 chainPitch 상승, 틀림이면 0으로 초기화', () => {
    let c = 0
    c = nextLetterChain(c, 'symbolOk')
    expect(c).toBe(0)
    c = nextLetterChain(c, 'letterComplete')
    expect(c).toBe(1)
    expect(letterPitch(c)).toBeCloseTo(chainPitch(1), 6)

    c = nextLetterChain(c, 'letterComplete')
    expect(c).toBe(2)
    expect(letterPitch(c)).toBeGreaterThan(letterPitch(1))

    c = nextLetterChain(c, 'wordComplete', true)
    expect(c).toBe(3)
    expect(letterPitch(c)).toBeGreaterThan(letterPitch(2))

    // 틀림·시간 초과·끝은 사슬 초기화
    for (const ev of ['symbolMistake', 'letterMistake', 'timeout', 'gameOver'] as const) {
      expect(nextLetterChain(3, ev)).toBe(0)
    }
    expect(nextLetterChain(3, 'wordComplete', false)).toBe(0)
  })

  it('appendRibbonStamp: 최대 MAX_RIBBON_STAMPS개까지만 유지해 리본 넘침을 막는다', () => {
    let list: RibbonStamp[] = []
    for (let i = 1; i <= MAX_RIBBON_STAMPS + 4; i++) {
      list = appendRibbonStamp(list, { id: i, symbol: i % 2 ? '.' : '-', kind: 'ok' })
    }
    expect(list).toHaveLength(MAX_RIBBON_STAMPS)
    expect(list[0].id).toBe(5)
    expect(list[list.length - 1].id).toBe(MAX_RIBBON_STAMPS + 4)
  })

  it('keyStatusLabel: 상태별 1줄 안내 문구', () => {
    expect(keyStatusLabel(false, false, false, true)).toBe('Key off')
    expect(keyStatusLabel(false, false, false, false)).toBe('Hold to key')
    expect(keyStatusLabel(true, false, false, false)).toBe('Setting pace…')
    expect(keyStatusLabel(true, false, true, false)).toBe('Dot… hold for dash')
    expect(keyStatusLabel(true, true, true, false)).toBe('Dash ready — release')
  })

  it('resultGoalNote: 기존 Best 기준 새 기록·동점·격차 문구(새 저장 키 없음)', () => {
    expect(resultGoalNote(0, 0)).toBeNull()
    expect(resultGoalNote(120, 0)).toEqual({ kind: 'new-best', text: 'New best!' })
    expect(resultGoalNote(500, 400)).toEqual({ kind: 'new-best', text: 'New best!' })
    expect(resultGoalNote(400, 400)).toEqual({ kind: 'tied', text: 'Tied your best (400)' })
    expect(resultGoalNote(399, 400)).toEqual({ kind: 'gap', text: 'Best 400 — 1 pt to beat' })
    expect(resultGoalNote(250, 400)).toEqual({ kind: 'gap', text: 'Best 400 — 150 pts to beat' })
  })

  it('같은 입력 시각열 → 같은 엔진 상태(엔진 무변경 확인)', () => {
    const runSeq = (seed: number) => {
      let s = createGame(seed)
      const first = s.target[0].pattern[0]
      let t = 100
      s = reduce(s, { type: 'down', t })
      t += first === '.' ? 100 : 300
      s = reduce(s, { type: 'up', t })
      t += 100
      s = reduce(s, { type: 'tick', t })
      return s
    }
    expect(runSeq(20261220)).toEqual(runSeq(20261220))
  })
})
