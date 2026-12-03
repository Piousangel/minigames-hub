import { describe, expect, it } from 'vitest'
import { VINES, evalVine, solve } from './engine'
import { dailyBoard, dailyK } from './daily'
import { DAILY_KEY, TRIAL_BOARD, TRIAL_BOARDS, TRIAL_K, TUTORIAL_BOARD, TUTORIAL_RIGHT, TUTORIAL_WRONG, freshProgress, mergeRecord, parseRecord, playVine, resolveDay, shareText, wiltsOf, type DailyRecord, type Progress } from './play'
import { DAILY_POOL } from './daily'
import { parseBoard } from './engine'
import { gradeBoard } from './generator'

const date = '2026-12-05'
const board = dailyBoard(date)
const k = dailyK(date)
const sols = solve(board)
const wrong = VINES.map((_, i) => i).filter((i) => !sols.includes(i))

const rec = (p: Progress, extra: Partial<DailyRecord> = {}): DailyRecord => ({ date, startMs: 1, endMs: null, ...p, ...extra })

describe('한 판 진행', () => {
  it('해 K개를 다 찾으면 끝·이김, 시도 순서는 🌸', () => {
    let p = freshProgress()
    for (const v of sols) p = playVine(board, k, p, VINES[v]).progress
    expect(p).toEqual({ found: sols, tries: Array(k).fill('f'), done: true, won: true })
  })
  it('실수 3번이면 끝·짐, 그 뒤 정답을 그어도 바뀌지 않는다', () => {
    let p = freshProgress()
    for (const v of wrong.slice(0, 3)) p = playVine(board, k, p, VINES[v]).progress
    expect(wiltsOf(p)).toBe(3)
    expect(p.done && !p.won).toBe(true)
    const after = playVine(board, k, p, VINES[sols[0]])
    expect(after.progress).toBe(p)
  })
  it('맞닿지 않은 3칸·이미 찾은 덩굴은 실수가 아니다', () => {
    let p = playVine(board, k, freshProgress(), VINES[sols[0]]).progress
    const again = playVine(board, k, p, [...VINES[sols[0]]].reverse())
    expect(again.verdict.kind).toBe('again')
    expect(again.progress).toBe(p)
    p = playVine(board, k, p, [0, 2, 8]).progress
    expect(p.tries).toEqual(['f'])
  })
  it('÷가 나누어떨어지지 않는 덩굴은 실수 1', () => {
    const nd = VINES.findIndex((v) => evalVine(board.start, board.tags, v).value === null)
    if (nd < 0) return
    expect(playVine(board, k, freshProgress(), VINES[nd]).progress.tries).toEqual(['w'])
  })
})

describe('오늘 기록(새로고침으로 실수 지우기 차단)', () => {
  it('왕복: 저장한 진행을 그대로 되살린다', () => {
    const p = playVine(board, k, freshProgress(), VINES[wrong[0]]).progress
    const r = rec(p)
    expect(parseRecord(JSON.stringify(r))).toEqual(r)
  })
  it('망가진·조작된 기록은 null(실수 4개, 찾은 수와 🌸 수 불일치, 덩굴 번호 밖, 중복)', () => {
    expect(parseRecord('{')).toBeNull()
    expect(parseRecord(JSON.stringify(rec({ found: [], tries: ['w', 'w', 'w', 'w'], done: true, won: false })))).toBeNull()
    expect(parseRecord(JSON.stringify(rec({ found: [1], tries: [], done: false, won: false })))).toBeNull()
    expect(parseRecord(JSON.stringify(rec({ found: [40], tries: ['f'], done: false, won: false })))).toBeNull()
    expect(parseRecord(JSON.stringify(rec({ found: [3, 3], tries: ['f', 'f'], done: false, won: false })))).toBeNull()
  })
  it('같은 날: 다른 탭이 더 진행했거나 끝냈으면 그 기록을 지킨다(덜 진행한 탭이 덮지 못함)', () => {
    const one = rec({ found: [], tries: ['w'], done: false, won: false })
    const two = rec({ found: [], tries: ['w', 'w'], done: false, won: false })
    expect(mergeRecord(two, one, date)).toEqual(two)
    expect(mergeRecord(one, two, date)).toEqual(two)
    const done = rec({ found: [], tries: ['w', 'w', 'w'], done: true, won: false })
    expect(mergeRecord(done, rec(freshProgress()), date)).toEqual(done)
  })
  it('리뷰 ① 지적 1: 먼저 끝난 기록은 다른 탭의 나중 기록(이긴 판)에 덮이지 않는다', () => {
    const lost = rec({ found: [], tries: ['w', 'w', 'w'], done: true, won: false })
    const won = rec({ found: sols, tries: Array(sols.length).fill('f'), done: true, won: true })
    expect(mergeRecord(lost, won, date)).toEqual(lost)
  })
  it('리뷰 ① 지적 1: 같은 길이면 저장된 쪽을 지킨다(실수 2 → 1로 줄지 않음)', () => {
    const stored = rec({ found: [], tries: ['w', 'w'], done: false, won: false })
    const stale = rec({ found: [sols[0]], tries: ['w', 'f'], done: false, won: false })
    expect(mergeRecord(stored, stale, date)).toEqual(stored)
  })
  it('어제 기록은 오늘 판에 덮인다', () => {
    const y = rec({ found: [], tries: ['w'], done: false, won: false }, { date: '2026-12-04' })
    const t = rec(freshProgress())
    expect(mergeRecord(y, t, date)).toEqual(t)
  })
})

describe('공유 글(칸 위치 없음)', () => {
  it('이김: 시도 순서 · 실수 · 시간 · 연속', () => {
    expect(shareText({ number: 1, k: 4, tries: ['f', 'w', 'f', 'f', 'f'], won: true, found: 4, ms: 102_000, streak: 3 })).toBe('Sprout Sums #1 🌼\n🌸🍂🌸🌸🌸 · 1 wilt · 1:42 · 3-day streak')
  })
  it('짐: 찾은 수', () => {
    expect(shareText({ number: 2, k: 2, tries: ['w', 'f', 'w', 'w'], won: false, found: 1, ms: null, streak: 0 })).toBe('Sprout Sums #2\n🍂🌸🍂🍂 · 1/2 vines')
  })
  it('숫자·기호·칸 번호를 담지 않는다', () => {
    const t = shareText({ number: 1, k: 4, tries: ['f', 'f', 'f', 'f'], won: true, found: 4, ms: 60_000, streak: 1 })
    expect(t).not.toMatch(/[×÷+]/)
    expect(t).not.toContain(String(board.target))
  })
})

describe('풀 밖 시범 판(답 유출 방지)', () => {
  it('시범 판·튜토리얼 판 모두 풀 364판에 없고 관문(K=3)을 통과하며, 서로 다른 판이다', () => {
    expect(TRIAL_BOARDS.length).toBeGreaterThanOrEqual(5)
    expect(TRIAL_BOARDS.map((t) => t.board)).toContain(TRIAL_BOARD)
    expect(new Set(TRIAL_BOARDS.map((b) => parseBoard(b.board).tags.map((t) => t.op + t.n).join())).size).toBe(TRIAL_BOARDS.length)
    for (const b of TRIAL_BOARDS) {
      expect(DAILY_POOL).not.toContain(b.board)
      expect(gradeBoard(parseBoard(b.board), b.k)).toBeNull()
    }
    expect(DAILY_POOL).not.toContain(TUTORIAL_BOARD)
    expect(gradeBoard(parseBoard(TUTORIAL_BOARD), TRIAL_K)).toBeNull()
    for (const b of TRIAL_BOARDS) expect(parseBoard(TUTORIAL_BOARD).tags).not.toEqual(parseBoard(b.board).tags)
  })
  it('튜토리얼: 정답 예시는 해, 오답 예시는 해가 아니고 겹치는 화분이 없다', () => {
    const t = parseBoard(TUTORIAL_BOARD)
    const sol = solve(t).map((v) => VINES[v].join(''))
    expect(sol).toContain(TUTORIAL_RIGHT.join(''))
    expect(sol).not.toContain(TUTORIAL_WRONG.join(''))
    expect(evalVine(t.start, t.tags, TUTORIAL_RIGHT)).toEqual({ steps: [36, 12, 10], value: 10 })
    expect(evalVine(t.start, t.tags, TUTORIAL_WRONG).value).not.toBe(t.target)
    expect(TUTORIAL_WRONG.some((c) => TUTORIAL_RIGHT.includes(c))).toBe(false)
  })
})

describe('연습 판 여러 개(4조 [상]: 다시 하면 같은 판)', () => {
  it('6개 모두 풀에 없고, 서로 다르며, 튜토리얼 판과도 다르고, 각자 K로 관문 통과', () => {
    expect(TRIAL_BOARDS.length).toBeGreaterThanOrEqual(3)
    expect(new Set(TRIAL_BOARDS.map((t) => t.board)).size).toBe(TRIAL_BOARDS.length)
    for (const t of TRIAL_BOARDS) {
      expect(DAILY_POOL).not.toContain(t.board)
      expect(t.board).not.toBe(TUTORIAL_BOARD)
      expect([t.board, gradeBoard(parseBoard(t.board), t.k)]).toEqual([t.board, null])
    }
    expect(new Set(TRIAL_BOARDS.map((t) => t.k))).toEqual(new Set([2, 3, 4]))
  })
})

describe('첫 연습 판은 쉬운 판(D-1203-02 3)', () => {
  it('× ÷ 꼬리표 2개 이하, 정답끼리 함께 쓰는 화분 1개 이하', () => {
    const b = parseBoard(TRIAL_BOARDS[0].board)
    expect(b.tags.filter((t) => t.op === 'x' || t.op === '/').length).toBeLessThanOrEqual(2)
    const count = new Map<number, number>()
    for (const v of solve(b)) for (const c of VINES[v]) count.set(c, (count.get(c) ?? 0) + 1)
    expect([...count.values()].filter((n) => n > 1).length).toBeLessThanOrEqual(1)
  })
})

describe('/tools 날짜 지정(D-1202-19 3)', () => {
  it('공개 경로(allow=false)는 ?day·?trial을 무시한다', () => {
    expect(resolveDay('?day=2026-12-07', '2026-12-03', false)).toEqual({ date: '2026-12-03', override: false, trial: false })
    expect(resolveDay('?trial', '2026-12-03', false)).toEqual({ date: '2026-12-03', override: false, trial: false })
  })
  it('/tools: ?day=는 그날 판(기록 안 함), ?trial은 시범 판, 잘못된 날짜·오늘과 같은 날은 평소대로', () => {
    expect(resolveDay('?day=2026-12-07', '2026-12-03', true)).toEqual({ date: '2026-12-07', override: true, trial: false })
    expect(resolveDay('?trial=1', '2026-12-03', true)).toEqual({ date: '2026-12-03', override: true, trial: true })
    expect(resolveDay('?day=12-07', '2026-12-03', true).override).toBe(false)
    expect(resolveDay('?day=2026-02-31', '2026-12-03', true).date).toBe('2026-12-03')
    expect(resolveDay('?day=2026-12-03', '2026-12-03', true).override).toBe(false)
  })
  it('공개 뒤 /tools(pastOnly): 미래 날짜 ?day는 무시, 지난 날짜만', () => {
    expect(resolveDay('?day=2026-12-09', '2026-12-08', true, true)).toEqual({ date: '2026-12-08', override: false, trial: false })
    expect(resolveDay('?day=2026-12-06', '2026-12-08', true, true)).toEqual({ date: '2026-12-06', override: true, trial: false })
  })
  it('저장 키는 v1 이름 그대로', () => {
    expect(DAILY_KEY).toBe('sprout-sums:daily:v1')
  })
})
