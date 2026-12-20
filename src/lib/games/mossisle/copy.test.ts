import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STAGE_NAMES } from '@/components/mossisle/draw'
import { guide } from '@/content/guides/moss-isle'
import { GAME_INTROS } from '../gameIntros'
import { gamePages } from '../registry'
import { fixedBot, playBot } from './bots'
import { createGame, DAILY_LEN, EASY_COUNT, EASY_STAGES, LATE_STAGES, OUT_TICKS, R_RING, RADII, runAngles, STAGE_POINTS, START_ANGLE, STEP_HZ } from './engine'
import { GOLDEN } from './golden'

/**
 * #726 리뷰 ② 2: Moss Isle 소개·가이드·FAQ가 실제 엔진 동작과 서로 맞는지.
 * - 합치기로 커진 물체가 작은 이웃을 고리 밖으로 밀어내 끝나는 판이 있다(리뷰 실측: 연습 600판 중 111판,
 *   가이드 FAQ 'a small piece pushed outward when a merge made a bigger one'). → '합치기로는 끝나지 않는다'는 문장 0.
 * - 엔진은 위치 기반 접촉(반발 계수 없음)이라 물체가 튕기지 않는다(가이드 'Pieces do not bounce'). → '튕긴다'는 문장 0.
 */
const page = gamePages.find((p) => p.slug === 'moss-isle')!
const texts: [string, string][] = [
  ['gameIntros', GAME_INTROS['moss-isle']],
  ['guide', JSON.stringify(guide)],
  ['registry', JSON.stringify(page)],
]
const faq = (q: RegExp) => page.faq.find((f) => q.test(f.q))!.a

describe('Moss Isle 소개·가이드·FAQ — 엔진과 같은 말', () => {
  it('세 곳 모두 글이 있다(검사가 빈 글로 통과하지 않게)', () => {
    for (const [, t] of texts) expect(t?.length ?? 0).toBeGreaterThan(500)
  })

  it('합치기 뒤 밀려나 끝나는 판이 있으므로 "합치기로는 끝나지 않는다"는 주장 0', () => {
    for (const [where, t] of texts) {
      expect(t, where).not.toMatch(/cannot end your game/i)
      expect(t, where).not.toMatch(/merge (cannot|can't|can not|never) (throw|push|end)/i)
      expect(t, where).not.toMatch(/lucky merge/i)
    }
    // FAQ·가이드가 그 끝을 실제로 설명한다
    expect(JSON.stringify(guide)).toMatch(/pushed outward when a merge/)
  })

  it('물체는 튕기지 않는다 — "bounce/bouncing"은 "do not bounce" 한 곳뿐', () => {
    for (const [where, t] of texts) {
      const rest = t.replace(/do not bounce/gi, '')
      expect(rest, where).not.toMatch(/bounc/i)
    }
  })
})

/** 엔진 '공개 글 수치' 테스트와 같은 오늘의 판 20일(공개일부터) */
const DATES = Array.from({ length: 20 }, (_, i) => new Date(Date.UTC(2026, 11, 19 + i)).toISOString().slice(0, 10))
const WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

// #726 공개 글 사실 대조(12-17): 문장 단위로 엔진·화면 코드와 맞춘 주장. 옛 문장이 돌아오면 빨강.
describe('Moss Isle 공개 글 사실 대조 — 숫자·규칙은 엔진에서 읽는다', () => {
  it('끝: 오늘의 판은 30개를 다 놓으면 끝난다 — "only ends / ends only" 단정 0, 끝 설명 세 곳이 완주 끝을 말한다', () => {
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(g.status).toBe('done')
    expect(g.index).toBe(DAILY_LEN)
    for (const [where, t] of texts) expect(t, where).not.toMatch(/only ends when|ends only when|The game ends when a piece/i)
    expect(faq(/When does the game end/)).toContain(`on today’s board, once all ${DAILY_LEN} pieces are placed`)
    expect(page.howToPlay.join(' ')).toContain(`also ends once all ${DAILY_LEN} are placed`)
    expect(GAME_INTROS['moss-isle']).toContain(`Today's board ends once all ${DAILY_LEN} pieces are placed`)
  })

  it('고정 각도 봇: 점수는 판마다 달라 "중앙 6"이고 5~9개째에 고리 끝 — "scored 6 points"·"sixth piece"·"in six pieces" 0', () => {
    const runs = DATES.map((date) => playBot({ mode: 'daily', date }, fixedBot(START_ANGLE)).game)
    const drops = runs.map((g) => g.index)
    expect(runs.every((g) => g.status === 'over' && g.overReason === 'ring')).toBe(true)
    expect(new Set(runs.map((g) => g.score)).size, '점수가 한 값이면 "median"이 필요 없다').toBeGreaterThan(1)
    const lo = Math.min(...drops)
    const hi = Math.max(...drops)
    expect([lo, hi]).toEqual([5, 9])
    for (const [where, t] of texts) {
      expect(t, where).not.toMatch(/scored 6 points|scoring 6 points|sixth piece|in six pieces/i)
      // '6 points'·'score of 6'은 모두 중앙값으로만 쓴다
      expect((t.match(/\b6 points\b/g) ?? []).length, where).toBe((t.match(/median of 6 points/g) ?? []).length)
      expect((t.match(/score of 6\b/g) ?? []).length, where).toBe((t.match(/median score of 6\b/g) ?? []).length)
    }
    const range = `${WORD[lo]} to ${WORD[hi]} pieces`
    expect(GAME_INTROS['moss-isle']).toContain(range)
    expect(faq(/same spot/)).toContain(range)
    expect(guide.sections[0].paragraphs.join(' ')).toContain(range)
    expect(guide.description).toContain(`within ${WORD[hi]} pieces`)
    expect(guide.sections[2].paragraphs.join(' ')).toContain(`never placed more than ${WORD[hi]}`)
    // 사람형 봇 중앙 318(엔진 '공개 글 수치' 테스트가 고정) · 20일
    for (const [where, t] of [texts[0], texts[1], ['registry FAQ', faq(/same spot/)]] as const) {
      expect(t, where).toContain('median of 318')
      expect(t, where).toContain(`${DATES.length} daily boards`)
    }
  })

  it('첫 합치기: 같은 자리에 두 번이면 1초 안, 벌려 놓으면 안 합쳐진다 — "two taps" 단정 0', () => {
    const same = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), [START_ANGLE, START_ANGLE])
    expect(same.merges).toBe(1)
    expect(same.lastMergeTick, '"within seconds"').toBeLessThanOrEqual(STEP_HZ)
    expect(runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), [START_ANGLE, (START_ANGLE + 180) % 360]).merges).toBe(0)
    for (const [where, t] of texts) expect(t, where).not.toMatch(/two taps (give|make)/i)
    expect(GAME_INTROS['moss-isle']).toContain('two drops in the same spot')
    expect(JSON.stringify(guide)).toContain('two drops in the same spot')
  })

  it('물체는 구르지 않는다 — 엔진 물체에 회전 값이 없다(미끄러짐·밀림만), "roll" 0', () => {
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), [START_ANGLE])
    expect(Object.keys(g.bodies[0]).sort()).toEqual(['id', 'out', 'r', 'stage', 'vx', 'vy', 'x', 'y'])
    for (const [where, t] of texts) expect(t, where).not.toMatch(/\broll/i)
  })

  it('키보드: 문서 전체 키 처리는 Space뿐이고 화살표·Enter·↓는 판(캔버스)에 포커스가 있을 때만 — 글이 포커스를 말한다', () => {
    const ui = readFileSync(join(__dirname, '../../../components/mossisle/MossIsle.tsx'), 'utf8')
    expect(ui).toMatch(/document\.addEventListener\('keydown', onKey\)/)
    expect(ui).toMatch(/if \(e\.key !== ' ' \|\|/)
    expect(ui).toMatch(/onKeyDown=\{onKeyDown\}/)
    expect(ui).toMatch(/e\.key === 'ArrowLeft' \|\| e\.key === 'ArrowRight'/)
    for (const t of [page.howToPlay[1], faq(/How do I drop/)]) {
      expect(t).toMatch(/once the board has focus/i)
      expect(t).not.toMatch(/arrow keys move the aim and Space drops|arrow keys to aim and Space/)
    }
  })

  it('저장: 게임 기록은 키 하나(마지막 날의 첫 끝), 게임 페이지는 최근 목록·연속 기록도 남긴다 — "nothing else is stored" 0', () => {
    const saved = faq(/Is anything saved/)
    expect(saved).not.toMatch(/nothing else is stored|Only today’s first result/)
    expect(saved).toContain('until a later day’s first result replaces it')
    const rp = readFileSync(join(__dirname, '../../../components/RecordPlay.tsx'), 'utf8')
    expect(rp).toMatch(/RECENT_KEY = 'recent:games'/)
    expect(rp).toMatch(/saveStreak\('site:streak'/)
    expect(saved).toContain('recently played list and daily streak')
  })

  it('근거 없는 빈도·최상급·"always" 0', () => {
    for (const [where, t] of texts) {
      for (const re of [/quickest way/i, /Most short games/i, /always planning/i, /often a small piece/i, /how big scores happen/i, /until merges pull/i]) {
        expect(t, where).not.toMatch(re)
      }
    }
  })

  it('숫자: 단계 표·고리·틱·큐 규칙·점수 예시가 엔진 상수와 같다', () => {
    const table = guide.tables![0]
    expect(table.rows.slice(0, STAGE_NAMES.length).map((r) => [r[0], Number(r[1]), r[2]])).toEqual(
      STAGE_NAMES.map((n, k) => [n, RADII[k], k === 0 ? '—' : String(STAGE_POINTS[k])]),
    )
    expect(table.rows[STAGE_NAMES.length][2]).toBe(String(STAGE_POINTS[STAGE_NAMES.length]))
    expect(table.caption).toContain(`dashed ring is ${R_RING} from the centre`)
    expect(page.howToPlay[2]).toContain(`a Leaf is worth ${STAGE_POINTS[1]} points and a Stump ${STAGE_POINTS[6]}`)
    expect(page.howToPlay[2]).toContain(`clear away for ${STAGE_POINTS[7]}`)
    for (let k = 2; k <= STAGE_NAMES.length; k++) expect(STAGE_POINTS[k], 'each new stage scores double').toBe(2 * STAGE_POINTS[k - 1])
    expect(OUT_TICKS / STEP_HZ).toBe(0.5)
    // 고리 끝 0.5초는 소개·게임 페이지가 말한다(가이드는 '판이 다 멈춘 뒤에만 센다'까지)
    for (const [where, t] of [texts[0], texts[2]]) expect(t, where).toContain('half a second')
    expect(STEP_HZ).toBe(60)
    expect(JSON.stringify(guide)).toContain('sixty a second')
    expect(90 / STEP_HZ, "엔진 관문 '90틱 안 정착' = 1.5초").toBe(1.5)
    expect(GAME_INTROS['moss-isle']).toContain('within a second and a half')
    expect([EASY_COUNT, STAGE_NAMES[EASY_STAGES - 1], STAGE_NAMES[LATE_STAGES - 1]]).toEqual([8, 'Clover', 'Mushroom'])
    expect(JSON.stringify(guide)).toContain('the first eight pieces are no bigger than a Clover')
    expect(JSON.stringify(guide)).toContain('pieces up to a Mushroom can arrive')
    // 마찰 '약 27도' = atan(MU_S)
    const mu = Number(/const MU_S = ([\d.]+)/.exec(readFileSync(join(__dirname, 'engine.ts'), 'utf8'))![1])
    expect(JSON.stringify(guide)).toContain(`about ${Math.round((Math.atan(mu) * 180) / Math.PI)} degrees`)
  })
})
