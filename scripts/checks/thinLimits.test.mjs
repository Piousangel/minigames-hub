// check:thin 기준값 대조(#513, D-1208-02 선택 2): thin.mjs LIMITS = D-1206-01 재신청 조건 값. 값을 바꾸면(완화든 강화든) 빨강.
// 기준값은 결정 기록(DECISIONS.md D-1206-01 표)을 고치는 팀 결정으로만 바꾼다 — 그때 이 파일과 결정 기록을 같은 PR에서 고친다.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LIMITS, analyze, formatTable } from './thin.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** D-1206-01 ①②③ 값(하드코딩 — thin.mjs에서 가져오지 않는다) */
const D_1206_01 = {
  editorialMin: 500, // ① 편집 본문 최소 ≥500
  editorialP25: 550, // ① p25 ≥550
  top20Min: 800, // ① 상위 20 ≥800
  templateMax: 0.1, // ③ 틀 5-gram 비율 게임별 ≤10%
  templateDf: 0.3, // ③ 틀 5-gram = 게임 30% 이상에 나오는 것(12-06 실측 정의)
  measuredGoal: 25, // ② data-measured 통과 게임 ≥25
  shingle: 5, // ③ 5-gram
}

describe('check:thin LIMITS = D-1206-01 기준값(#513)', () => {
  it('LIMITS는 D-1206-01 값과 정확히 같다(키 추가·삭제·값 변경 모두 빨강)', () => {
    expect({ ...LIMITS }).toStrictEqual(D_1206_01)
  })

  it('LIMITS는 얼어 있다(실행 중 덮어쓰기로 기준을 바꿀 수 없다)', () => {
    expect(Object.isFrozen(LIMITS)).toBe(true)
    expect(() => {
      'use strict'
      LIMITS.editorialMin = 1
    }).toThrow()
    expect(LIMITS.editorialMin).toBe(500)
  })

  it('결정 기록(DECISIONS.md D-1206-01 표)에 같은 값이 적혀 있다', () => {
    const md = readFileSync(path.join(ROOT, 'DECISIONS.md'), 'utf8')
    const start = md.indexOf('## 2026-12-06 D-1206-01')
    expect(start).toBeGreaterThan(-1)
    const sec = md.slice(start, md.indexOf('\n## ', start + 10))
    const row = (n) => sec.split('\n').find((l) => l.startsWith(`     | ${n} |`)) ?? ''
    expect(row('①')).toMatch(new RegExp(`최소 ≥${D_1206_01.editorialMin} · p25 ≥${D_1206_01.editorialP25}, 상위 20은 ≥${D_1206_01.top20Min}`))
    expect(row('②')).toMatch(new RegExp(`통과 게임 ≥${D_1206_01.measuredGoal}`))
    expect(row('③')).toMatch(new RegExp(`게임별 ≤${D_1206_01.templateMax * 100}%`))
    expect(sec).toMatch(new RegExp(`틀 5-gram\\(게임 ${D_1206_01.templateDf * 100}% 이상에 나오는 것\\)`))
  })

  it('표·판정이 LIMITS를 쓴다 — 경계값(500·550)에서 충족, 1 아래에서 미달', () => {
    const LD = '<script type="application/ld+json">{"@type":"VideoGame"}</script>'
    const page = (n, seed) =>
      `<html><head>${LD}</head><body><main data-game-page><section><h2>About G</h2><p>${Array.from({ length: n - 2 }, (_, i) => `w${seed}x${i}`).join(' ')}</p></section></main></body></html>`
    const ok = analyze([{ name: 'a.html', html: page(550, 1) }, { name: 'b.html', html: page(550, 2) }])
    const g = (r, name) => r.gates.find((x) => x.name === name)
    expect(g(ok, '편집 본문 최소').ok).toBe(true)
    expect(g(ok, '편집 본문 p25').ok).toBe(true)
    const low = analyze([{ name: 'a.html', html: page(499, 1) }, { name: 'b.html', html: page(549, 2) }])
    expect(g(low, '편집 본문 최소').ok).toBe(false)
    expect(g(low, '편집 본문 p25').ok).toBe(false)
    const t = formatTable(ok)
    expect(t).toContain('| ≥500 |')
    expect(t).toContain('| ≥550 |')
    expect(t).toContain('| ≥25 |')
    expect(t).toContain('| ≤10.0% |')
  })
})
