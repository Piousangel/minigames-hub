import { describe, expect, it } from 'vitest'
import { PROTO_BOARDS } from '../dusksling/boards'
import { fire, newGame } from '../dusksling/engine'
import { oneShotStats } from '../dusksling/measure'
import { guide } from '@/content/guides/sunflower-drop'
import { DROP_BOARDS } from './boards'

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/

describe('Sunflower Drop 공개 5판', () => {
  it('판 모양은 사람 테스트(#654) 시제품 5판과 칸 단위로 같다 — 판 수 5 그대로(확대는 플레이테스트 통과 뒤)', () => {
    expect(DROP_BOARDS).toHaveLength(5)
    expect(DROP_BOARDS.map(({ fixed, bodies, pots }) => ({ fixed, bodies, pots }))).toEqual(
      PROTO_BOARDS.map(({ fixed, bodies, pots }) => ({ fixed, bodies, pots })),
    )
  })

  it('공개 화면 글(이름·힌트)에 한국어 0, 모든 판에 화분 자리(심을 자리 규칙)가 있다', () => {
    for (const b of DROP_BOARDS) {
      expect(HANGUL.test(b.name + b.hint), b.id).toBe(false)
      expect(b.pots.length, b.id).toBeGreaterThan(0)
    }
  })

  it('판 1은 80°·세기 12 한 번에 피고, 판 2는 같은 자리 78°·13이 화분 옆에 떨어져 시든다(같은 입력 = 같은 결과)', () => {
    const a = fire(newGame(DROP_BOARDS[0]), { a: 80, p: 12 })
    expect(a.status).toBe('bloom')
    for (let k = 0; k < 2; k++) {
      const g = fire(newGame(DROP_BOARDS[1]), { a: 78, p: 13 })
      expect(g.status).toBe('fail')
      expect(g.shots[0].verdict).toBe('wilt')
    }
    expect(fire(newGame(DROP_BOARDS[1]), { a: 76, p: 14 }).status).toBe('bloom')
  })

  it('공략 표(/guides/sunflower-drop)의 숫자 = 엔진 전수 계산(2,093 점프) — 맞힘·핌·화분 옆·아무 칸이나 핌(v2)', () => {
    const rows = DROP_BOARDS.map((b, i) => {
      const s = oneShotStats(b)
      const v2 = oneShotStats({ ...b, pots: [] })
      return [`${i + 1}. ${b.name}`, String(s.hits), String(s.blooms), String(s.wilts), String(v2.blooms)]
    })
    expect(guide.tables![0].rows).toEqual(rows)
  })
})
