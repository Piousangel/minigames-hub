import { describe, expect, it } from 'vitest'
import { gamePages } from '../registry'
import { GRID, LEVELS, type Level, MAX_PACKED_BLOCKS, type State, blockCells, slide, solveBFS, solvePath } from './engine'
import {
  DAILY_BANDS,
  DAILY_EPOCH,
  DAILY_PAR,
  DAILY_POOL,
  bestOn,
  dailyIndex,
  dailyLevel,
  dailyDifficulty,
  dailyNumber,
  dailyShareText,
  dailyPar,
  dailyWeekday,
  daysSinceEpoch,
  mergeDailyBest,
  parseDailyRecord,
  recordDailyStreak,
} from './daily'

const DAY = 86_400_000
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)

/** 블록 이름과 무관한 판 모양: 칸마다 '그 칸을 덮는 블록이 처음 나온 순서'(X는 X). */
function shape(lv: Level): string {
  const g: string[] = Array(GRID * GRID).fill('.')
  for (const b of lv.blocks) for (const c of blockCells(b)) g[c] = b.target ? 'X' : b.id
  const names = new Map<string, string>()
  return g.map((ch) => (ch === '.' || ch === 'X' ? ch : (names.get(ch) ?? (names.set(ch, String.fromCharCode(97 + names.size)), names.get(ch)!)))).join('')
}

describe('오늘의 정원 판 풀 (#299)', () => {
  it('364판(52주) — par 배열과 길이가 같다', () => {
    expect(DAILY_POOL).toHaveLength(364)
    expect(DAILY_PAR).toHaveLength(364)
  })

  // #304: 주석·문서의 블록 수가 실제와 어긋나면 실패(#301·#303 본문의 '최대 13'은 손 레벨만 센 값이었다).
  it('블록 수 실측: 손 레벨 최대 13 · 데일리 최대 14 — BFS 키 상한(MAX_PACKED_BLOCKS) 안', () => {
    const daily = Math.max(...DAILY_POOL.map((_, i) => dailyLevel(addDays(DAILY_EPOCH, i)).blocks.length))
    const hand = Math.max(...LEVELS.map((lv) => lv.blocks.length))
    expect({ hand, daily }).toEqual({ hand: 13, daily: 14 })
    expect(Math.max(hand, daily)).toBeLessThanOrEqual(MAX_PACKED_BLOCKS)
  })

  // 오답 검사: 풀 하나라도 풀리지 않거나 BFS 최소 수가 고정값과 다르면 실패.
  it('364판 전부 엔진 BFS로 풀리고 최소 수가 DAILY_PAR와 같다', { timeout: 120_000 }, () => {
    const wrong: string[] = []
    for (let i = 0; i < DAILY_POOL.length; i++) {
      const lv = dailyLevel(addDays(DAILY_EPOCH, i))
      const min = solveBFS(lv)
      if (min !== DAILY_PAR[i]) wrong.push(`#${i}: bfs ${min} ≠ par ${DAILY_PAR[i]}`)
    }
    expect(wrong).toEqual([])
  })

  it('요일 난이도 밴드 안(월 6–7 … 토 13–15 · 일 14–17), 주가 갈수록 평균이 오른다', () => {
    const byDay: number[][] = [[], [], [], [], [], [], []]
    for (let i = 0; i < DAILY_POOL.length; i++) {
      const date = addDays(DAILY_EPOCH, i)
      const wd = dailyWeekday(date)
      const [lo, hi] = DAILY_BANDS[wd]
      expect(DAILY_PAR[i], `${date} (${wd})`).toBeGreaterThanOrEqual(lo)
      expect(DAILY_PAR[i], `${date} (${wd})`).toBeLessThanOrEqual(hi)
      byDay[wd].push(DAILY_PAR[i])
    }
    const avg = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length
    const order = [1, 2, 3, 4, 5, 6, 0].map((d) => avg(byDay[d]))
    for (let k = 1; k < order.length; k++) expect(order[k]).toBeGreaterThan(order[k - 1])
  })

  // #302: 글로 적은 수 범위가 코드 밴드와 어긋나면 실패(#301 본문 '토일 14–17' ↔ 토 13–15 같은 불일치를 검사로).
  it('FAQ의 월·일 수 범위 = DAILY_BANDS', () => {
    const faq = gamePages.find((g) => g.slug === 'unblock')!.faq.map((f) => f.a).join(' ')
    expect(faq).toContain(`Monday boards take ${DAILY_BANDS[1].join('–')} moves`)
    expect(faq).toContain(`Sunday boards ${DAILY_BANDS[0].join('–')}`)
  })

  it('판 모양 중복 0 — 풀 안에서도, 손 레벨 27판과도', () => {
    const bank = new Set(LEVELS.map(shape))
    const seen = new Set<string>()
    for (let i = 0; i < DAILY_POOL.length; i++) {
      const s = shape(dailyLevel(addDays(DAILY_EPOCH, i)))
      expect(bank.has(s), `#${i} = 손 레벨`).toBe(false)
      expect(seen.has(s), `#${i} 중복`).toBe(false)
      seen.add(s)
    }
  })

  it('solvePath는 최소 수 길이의 실제 풀이다(오늘 판으로 끝까지 밀어 본다)', () => {
    const lv = dailyLevel(DAILY_EPOCH)
    const path = solvePath(lv)!
    expect(path).toHaveLength(DAILY_PAR[0])
    let st: State = { blocks: lv.blocks.map((b) => ({ ...b })), status: 'playing', moves: 0, levelIndex: 0 }
    for (const step of path) {
      const nx = slide(st, step.id, step.delta)
      expect(nx).not.toBe(st)
      st = nx
    }
    expect(st.status).toBe('won')
  })
})

describe('날짜 → 판', () => {
  it('같은 날짜 = 같은 판, 다음 날 = 다른 판, 364일 뒤 = 같은 판·같은 요일', () => {
    expect(dailyLevel('2026-12-05').blocks).toEqual(dailyLevel('2026-12-05').blocks)
    expect(dailyIndex('2026-12-01')).toBe(0)
    expect(dailyIndex('2026-12-02')).toBe(1)
    expect(dailyIndex(addDays('2026-12-01', 364))).toBe(0)
    expect(dailyWeekday(addDays('2026-12-01', 364))).toBe(dailyWeekday('2026-12-01'))
    expect(shape(dailyLevel('2026-12-02'))).not.toBe(shape(dailyLevel('2026-12-01')))
  })

  it('요일: 2026-12-01 = 화(2), 2026-12-06 = 일(0)', () => {
    expect(dailyWeekday('2026-12-01')).toBe(2)
    expect(dailyWeekday('2026-12-06')).toBe(0)
    expect(dailyPar('2026-12-07')).toBeLessThanOrEqual(7) // 월요일 = 가장 쉬움
  })

  it('EPOCH 이전·망가진 날짜도 던지지 않고 범위 안', () => {
    expect(dailyIndex('2026-11-30')).toBe(363)
    expect(dailyIndex('garbage')).toBe(0)
    expect(daysSinceEpoch('2026-13-40')).toBe(0)
    expect(dailyNumber('2026-12-01')).toBe(1)
    expect(dailyNumber('2026-12-31')).toBe(31)
    expect(dailyNumber('2020-01-01')).toBe(1)
  })
})

describe('오늘 기록(best:unblock:daily) — 손상 값 복원', () => {
  it('망가진 값은 전부 null(던지지 않음)', () => {
    for (const raw of [null, '', '{garbage', '7', 'null', '[]', '{"date":"x","moves":5}', '{"date":"2026-12-01","moves":0}', '{"date":"2026-12-01","moves":2.5}', '{"date":"2026-12-01","moves":"5"}', '{"date":"2026-12-01"}']) {
      expect(parseDailyRecord(raw), String(raw)).toBeNull()
    }
    expect(parseDailyRecord('{"date":"2026-12-01","moves":9}')).toEqual({ date: '2026-12-01', moves: 9 })
  })

  it('같은 날은 더 적은 수만, 다른 날 기록은 오늘 것이 아니다', () => {
    const r = { date: '2026-12-01', moves: 9 }
    expect(bestOn(r, '2026-12-01')).toBe(9)
    expect(bestOn(r, '2026-12-02')).toBeNull()
    expect(mergeDailyBest(r, '2026-12-01', 12, '2026-12-01')).toEqual(r)
    expect(mergeDailyBest(r, '2026-12-01', 8, '2026-12-01')).toEqual({ date: '2026-12-01', moves: 8 })
    expect(mergeDailyBest(r, '2026-12-02', 15, '2026-12-02')).toEqual({ date: '2026-12-02', moves: 15 })
    expect(mergeDailyBest(null, '2026-12-02', 15, '2026-12-02')).toEqual({ date: '2026-12-02', moves: 15 })
  })

  it('#302 더 나중 날짜 기록(다른 탭이 오늘 판을 푼 기록)은 어제 판 풀이가 덮지 않는다', () => {
    const today = { date: '2026-12-02', moves: 11 }
    expect(mergeDailyBest(today, '2026-12-01', 9, '2026-12-02')).toBe(today)
  })

  // #304 오답 검사: 시계를 앞으로 잘못 맞췄던 때의 미래 기록이 오늘 풀이를 막으면 실패(따라잡을 때까지 기록이 멈춤).
  it('#304 오늘보다 미래 날짜 기록은 오늘 풀이로 덮는다(자정 경계 가드는 그대로)', () => {
    const future = { date: '2027-03-01', moves: 5 }
    expect(mergeDailyBest(future, '2026-12-02', 12, '2026-12-02')).toEqual({ date: '2026-12-02', moves: 12 })
    // 자정을 넘겨 어제 판을 마저 푼 경우: 미래 기록은 버리고 그 판 날짜로
    expect(mergeDailyBest(future, '2026-12-01', 9, '2026-12-02')).toEqual({ date: '2026-12-01', moves: 9 })
    // 하루만 앞서 있어도 미래다
    expect(mergeDailyBest({ date: '2026-12-03', moves: 4 }, '2026-12-02', 8, '2026-12-02')).toEqual({ date: '2026-12-02', moves: 8 })
  })
})

describe('연속 기록(best:unblock:streak) — 날짜 경계 (#302)', () => {
  const s = (lastDate: string, streak: number, freezes = 0, maxStreak = streak) => ({ lastDate, streak, freezes, maxStreak })
  it('마지막 날짜(= 오늘)보다 과거 날짜 풀이는 같은 객체 그대로(저장 안 함)', () => {
    const today = s('2026-12-02', 6, 1)
    expect(recordDailyStreak(today, '2026-12-01', '2026-12-02')).toBe(today) // 다른 탭이 오늘 판을 이미 풂
  })
  // #304 오답 검사: 저장된 마지막 날짜가 오늘(기기 시계)보다 미래면 — 시계를 앞으로 잘못 맞췄다 바로잡은 흔적 —
  // 그대로 두면 실제 날짜가 따라잡을 때까지 연속이 멈춘다. 오늘 날짜로 다시 시작하지 않으면 실패.
  it('#304 오늘보다 미래인 마지막 날짜는 오늘 기준으로 정상화: 연속 1, 최고 기록 보존', () => {
    const ahead = s('2027-03-01', 7, 1)
    expect(recordDailyStreak(ahead, '2026-12-02', '2026-12-02')).toEqual({ lastDate: '2026-12-02', streak: 1, freezes: 0, maxStreak: 7 })
    // 하루만 앞서 있어도(시계 +1일) 멈추지 않는다
    expect(recordDailyStreak(s('2026-12-03', 4), '2026-12-02', '2026-12-02')).toMatchObject({ lastDate: '2026-12-02', streak: 1, maxStreak: 4 })
    // 자정을 넘겨 어제 판을 마저 풀었는데 저장값이 미래: 그 판 날짜로 정상화(미래 날짜를 남기지 않음)
    expect(recordDailyStreak(ahead, '2026-12-01', '2026-12-02')).toMatchObject({ lastDate: '2026-12-01', streak: 1, maxStreak: 7 })
  })
  it('어제 +1, 같은 날 그대로, 이틀 건너뜀 리셋(최고 보존), 기록 없음 1', () => {
    expect(recordDailyStreak(s('2026-11-30', 4), '2026-12-01', '2026-12-01')).toMatchObject({ lastDate: '2026-12-01', streak: 5 })
    const same = s('2026-12-01', 4)
    expect(recordDailyStreak(same, '2026-12-01', '2026-12-01')).toBe(same)
    expect(recordDailyStreak(s('2026-11-29', 6), '2026-12-01', '2026-12-01')).toMatchObject({ lastDate: '2026-12-01', streak: 1, maxStreak: 6 })
    expect(recordDailyStreak(undefined, '2026-12-01', '2026-12-01')).toMatchObject({ lastDate: '2026-12-01', streak: 1 })
  })
  it('망가진 마지막 날짜는 과거·미래로 보지 않고 새로 시작', () => {
    expect(recordDailyStreak(s('garbage', 3), '2026-12-01', '2026-12-01')).toMatchObject({ lastDate: '2026-12-01', streak: 1 })
  })
})

// #307 오답 검사(#306 리뷰 ② 부족 1): 시계가 앞선 채 연 Daily 판을 푸는 사이 시계가 바로잡히면 '판 날짜 > today'.
// 그 풀이가 미래 날짜를 다시 저장하거나 실제 연속을 1로 깎으면 실패 — 같은 객체(저장 안 함)를 돌려줘야 한다.
describe('#307 판 날짜가 오늘보다 미래인 풀이는 저장하지 않는다', () => {
  const s = (lastDate: string, streak: number, freezes = 0, maxStreak = streak) => ({ lastDate, streak, freezes, maxStreak })
  it('mergeDailyBest: 기존 기록(또는 null)을 그대로 돌려준다', () => {
    const rec = { date: '2026-12-01', moves: 9 }
    expect(mergeDailyBest(rec, '2027-03-01', 12, '2026-12-02')).toBe(rec)
    expect(mergeDailyBest(null, '2027-03-01', 12, '2026-12-02')).toBeNull()
    // 기존 기록도 미래여도 새 미래 값으로 바꾸지 않는다
    const future = { date: '2027-03-05', moves: 4 }
    expect(mergeDailyBest(future, '2026-12-03', 12, '2026-12-02')).toBe(future)
  })
  it('recordDailyStreak: 기존 연속(또는 undefined)을 그대로 돌려준다', () => {
    const prev = s('2026-12-01', 5, 1)
    expect(recordDailyStreak(prev, '2027-03-01', '2026-12-02')).toBe(prev)
    expect(recordDailyStreak(undefined, '2027-03-01', '2026-12-02')).toBeUndefined()
    expect(recordDailyStreak(prev, '2026-12-03', '2026-12-02')).toBe(prev) // 하루만 앞서도
  })
  it('판 날짜 = today·과거는 예전과 같다', () => {
    expect(recordDailyStreak(s('2026-12-01', 5), '2026-12-02', '2026-12-02')).toMatchObject({ lastDate: '2026-12-02', streak: 6 })
    expect(mergeDailyBest(null, '2026-12-01', 9, '2026-12-02')).toEqual({ date: '2026-12-01', moves: 9 })
  })
})

describe('화면 문구', () => {
  it('요일 난이도 이름', () => {
    expect(['2026-12-07', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'].map(dailyDifficulty)).toEqual([
      'Easy',
      'Medium',
      'Medium',
      'Hard',
      'Hard',
      'Expert',
      'Expert',
    ])
  })

  it('공유 글은 번호·요일·꽃·수만 — 판 모양(격자 글자)은 담지 않는다', () => {
    const t = dailyShareText('2026-12-01', 10, 9, 2, 4)
    expect(t).toBe('Unblock Daily Garden #1 (Tue · Medium)\n🌸🌸🌱 10 moves · par 9 · 4-day streak')
    expect(t).not.toContain(DAILY_POOL[0].slice(0, 6))
    expect(dailyShareText('2026-12-01', 9, 9, 3, 1)).not.toContain('streak')
  })
})
