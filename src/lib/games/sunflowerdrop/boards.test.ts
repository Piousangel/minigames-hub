import { describe, expect, it } from 'vitest'
import { PROTO_BOARDS } from '../dusksling/boards'
import { allShots, fire, initialBodies, newGame, simulate } from '../dusksling/engine'
import { oneShotStats } from '../dusksling/measure'
import { guide } from '@/content/guides/sunflower-drop'
import { gamePages } from '../registry'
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
  // #693(#690 고칠 것 ①): 게임 FAQ의 정원 2 수치는 위에서 엔진에 묶인 공략 표 2행과 같아야 한다.
  it('게임 FAQ "Is there any luck involved?"의 정원 2 수치 = 공략 표 2행(맞힘·아무 칸이나 핌·핌)', () => {
    const [name, hits, blooms, , anyColumn] = guide.tables![0].rows[1]
    const a = gamePages.find((p) => p.slug === 'sunflower-drop')!.faq.find((f) => f.q === 'Is there any luck involved?')!.a
    expect(a).toContain(name.replace(/^\d+\. /, ''))
    expect(a).toContain(`${hits} of the ${allShots().length.toLocaleString('en-US')} possible jumps hit the tower`)
    expect(a).toContain(`${anyColumn} of those would win if the flower could land in any column`)
    expect(a).toContain(`only ${blooms} put it in the glowing pot`)
  })
  // 리뷰 #665 ①③: 공략·힌트 문구가 엔진과 반대로 가지 않게 문구의 근거를 고정한다.
  it('문구 근거: Clay Wall 핌은 토분 옆면(밀림이 줄을 따라 전해짐)·꽃잎 옆면은 닿지 않음, Tipping Pillar 윗면은 아무 일 없음·핌은 기둥 옆면 위쪽', () => {
    const hits = (b: (typeof DROP_BOARDS)[number]) => {
      const bodies = initialBodies(b)
      return allShots().flatMap((s) => {
        const r = simulate(b, bodies, s)
        const h = r.hit
        if (!h || h.type !== 'body') return []
        return [{ mat: bodies.find((x) => x.id === h.id)?.mat ?? null, kind: h.kind, face: h.face, y: h.cell[1], verdict: r.verdict }]
      })
    }
    const clay = hits(DROP_BOARDS[4])
    expect(clay.filter((h) => h.mat === 'petal' && h.face === 'side')).toEqual([])
    const clayBlooms = clay.filter((h) => h.verdict === 'bloom')
    expect(clayBlooms.filter((h) => h.mat === 'clay' && h.face === 'side').length).toBeGreaterThan(clayBlooms.length / 2)
    const pillar = hits(DROP_BOARDS[2]).filter((h) => h.kind === 'pillar')
    expect(pillar.filter((h) => h.face === 'vert').every((h) => h.verdict === 'none')).toBe(true)
    const pillarBlooms = pillar.filter((h) => h.verdict === 'bloom')
    expect(pillarBlooms.length).toBeGreaterThan(0)
    expect(pillarBlooms.every((h) => h.face === 'side' && h.y > 10)).toBe(true)
    expect(DROP_BOARDS[2].hint).toMatch(/side/)
    expect(DROP_BOARDS[4].hint).not.toMatch(/only the flower/)
  })
})
