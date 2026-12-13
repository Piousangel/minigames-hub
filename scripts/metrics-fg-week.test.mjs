// #550 꽃담 첫 주 측정표 + E3 판정(D-1209-05 ③④·D-1210-06) 오답 검사. 고정 표본 행 → 기대 칸.
// 떨어뜨릴 '그럴듯하지만 틀린 결과': 태그 vid와 done vid가 서로 다른 사람인데 E3 통과 · 세트 win을 done으로 셈 ·
// 미배포인데 표·판정이 나옴 · 문턱(48h·≥3·≥10·<30%·72h·n<30)을 한 칸 밀기 · T가 사이 구간인데 날짜를 냄.
import { describe, expect, it } from 'vitest'
import {
  E3_TAGS,
  FG_HEAD,
  alarmOne,
  e3Judge,
  fgDays,
  fgSchedule,
  fgWeekSection,
  formatUnavailable,
} from './metrics-fg-week.mjs'

const H = 3_600_000
const S = (minute, event, vid, n = 1, slug = 'fence-garden') => ({ minute, slug, event, vid, n })
const TG = (minute, tag, vid, n = 1) => ({ minute, tag, vid, n })
// A 예시: 12-11 07:00 KST 배포(= 12-10 22:00Z). B 예시: 12-14 13:07 KST(= 12-14 04:07Z).
const T_A = Date.parse('2026-12-10T22:00:00Z')
const T_B = Date.parse('2026-12-14T04:07:00Z')
const POSTED = [
  { channel: 'threads', at: '2026-12-13T03:30:00Z', url: 'https://quickminigames.site/fence-garden?daily=1&ref=threads-fence', status: 'posted' },
  { channel: 'bluesky', at: '2026-12-13T23:00:00Z', url: 'https://quickminigames.site/fence-garden?daily=1&ref=bluesky-fence', status: 'posted' },
]
const lines = (s) => s.split('\n').filter((l) => l.trim())

describe('fgSchedule — T(#464 포함 main deploy 성공 시각) → A/B 날짜 (D-1210-06 ①②③)', () => {
  it('A(≤12-11 07:07 KST): 지금 날짜 그대로 — D-1202-24 12-17·12-24 · #594 12-11~28·판독 12-29 · E3 스냅숏 12-17·판정 12-20 · D1 유효 12-12', () => {
    const s = fgSchedule(T_A)
    expect(s.case).toBe('A')
    expect(s).toMatchObject({
      baseDay: '2026-12-10',
      day1: '2026-12-11',
      d1From: '2026-12-12',
      judge: ['2026-12-17', '2026-12-24'],
      window594: ['2026-12-11', '2026-12-28'],
      read594: '2026-12-29',
      e3: { snapshot: '2026-12-17', judge: '2026-12-20' },
      alarmAt: T_A + 48 * H,
    })
  })

  it('A 경계: 12-10 22:07Z(=12-11 07:07 KST)는 A, 1분 뒤는 사이 구간(결정 밖 — 날짜 없음)', () => {
    expect(fgSchedule(Date.parse('2026-12-10T22:07:00Z')).case).toBe('A')
    const mid = fgSchedule(Date.parse('2026-12-10T22:08:00Z'))
    expect(mid.case).toBe('사이')
    expect(mid.judge).toBeUndefined()
  })

  it('B(≥12-14 13:07 KST): Day1 = T 다음 UTC일, 판정 Day1+7·+14, #594 [Day1, Day1+17]·판독 Day1+18, E3는 재등록', () => {
    const s = fgSchedule(T_B)
    expect(s.case).toBe('B')
    expect(s).toMatchObject({
      baseDay: '2026-12-14',
      day1: '2026-12-15',
      d1From: '2026-12-16',
      judge: ['2026-12-22', '2026-12-29'],
      window594: ['2026-12-15', '2027-01-01'],
      read594: '2027-01-02',
      e3: null,
    })
    expect(fgSchedule(Date.parse('2026-12-14T04:06:00Z')).case).toBe('사이')
  })

  it('상한: 12-16 23:59 KST(14:59Z)까지는 B 자동 이동, 그 뒤 배포는 자동 이동 중지(회의 안건)', () => {
    expect(fgSchedule(Date.parse('2026-12-16T14:59:00Z')).case).toBe('B')
    const late = fgSchedule(Date.parse('2026-12-16T15:00:00Z'))
    expect(late.case).toBe('상한 초과')
    expect(late.judge).toBeUndefined()
    expect(fgSchedule(null)).toBeNull()
  })
})

describe('fgDays — UTC 일별 distinct vid·판정 D1·start→done 중앙값·경보 ②③', () => {
  const AS_OF = Date.parse('2026-12-13T12:00:00Z')

  it('done은 fg_daily_done으로만 센다 — 세트·연습 win만 있는 vid는 0, 같은 vid 이벤트 여러 번은 1명', () => {
    const rows = [
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-a'),
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-a', 2),
      S('2026-12-11 01:12:00', 'fg_daily_done', 'v-a'),
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-b'),
      S('2026-12-11 01:30:00', 'win', 'v-b', 4),
      S('2026-12-11 02:00:00', 'view', 'v-c'),
      S('2026-12-11 02:00:00', 'fg_daily_start', 'v-other', 1, 'sprout-sums'), // 다른 slug
    ]
    const d = fgDays(rows, { T: T_A, asOf: AS_OF }).find((x) => x.day === '2026-12-11')
    expect(d).toMatchObject({ view: 1, start: 2, done: 1, doneSameDay: 1 })
  })

  it('날짜 칸: 배포 UTC일 = 잘린 날·기준선, Day1 = D1 부풀림(events.ts:79-86), 오늘 = 진행 중, 행 없는 날도 0으로 남는다', () => {
    const days = fgDays([S('2026-12-11 01:00:00', 'fg_daily_start', 'v-a')], { T: T_A, asOf: AS_OF })
    expect(days.map((d) => [d.day, d.note])).toEqual([
      ['2026-12-10', '잘린 날·기준선'],
      ['2026-12-11', 'D1 부풀림(events.ts:79-86)'],
      ['2026-12-12', ''],
      ['2026-12-13', '진행 중'],
    ])
    expect(days[2]).toMatchObject({ start: 0, done: 0 })
  })

  it('판정 D1 = d일 fg_return_d1 vid ÷ d−1일 fg_daily_done vid(부분집합 아님 — >100% 가능), 기준선 날은 전날이 T 전이라 없음', () => {
    const rows = [
      S('2026-12-11 01:00:00', 'fg_daily_done', 'v-a'),
      S('2026-12-11 01:00:00', 'fg_daily_done', 'v-b'),
      S('2026-12-12 01:00:00', 'fg_return_d1', 'v-a'),
      S('2026-12-12 01:00:00', 'fg_return_d1', 'v-z'), // 전날 done이 아닌 사람도 분자(D-1210-03 ③)
      S('2026-12-12 02:00:00', 'fg_return_d1', 'v-z'),
    ]
    const days = fgDays(rows, { T: T_A, asOf: AS_OF })
    expect(days.find((d) => d.day === '2026-12-12').d1).toEqual({ num: 2, den: 2 })
    expect(days.find((d) => d.day === '2026-12-10').d1).toBeNull()
  })

  it('start→done 중앙값(분): 같은 UTC일 첫 start → 첫 done, done이 start보다 이르면 뺀다', () => {
    const rows = [
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-a'),
      S('2026-12-11 01:04:00', 'fg_daily_done', 'v-a'), // 4분
      S('2026-12-11 02:00:00', 'fg_daily_start', 'v-b'),
      S('2026-12-11 02:10:00', 'fg_daily_done', 'v-b'), // 10분
      S('2026-12-11 03:00:00', 'fg_daily_start', 'v-c'),
      S('2026-12-11 03:30:00', 'fg_daily_done', 'v-c'), // 30분
      S('2026-12-11 05:00:00', 'fg_daily_start', 'v-d'),
      S('2026-12-11 04:00:00', 'fg_daily_done', 'v-d'), // done < start → 뺌
    ]
    const d = fgDays(rows, { T: T_A, asOf: AS_OF }).find((x) => x.day === '2026-12-11')
    expect(d.medianMin).toBe(10)
    expect(d.medianN).toBe(3)
    const even = fgDays(rows.slice(0, 4), { T: T_A, asOf: AS_OF }).find((x) => x.day === '2026-12-11')
    expect(even.medianMin).toBe(7)
  })

  const day = (start, done, copy = 0, fail = 0) => {
    const rows = []
    for (let i = 0; i < start; i++) rows.push(S('2026-12-12 01:00:00', 'fg_daily_start', `s${i}`))
    for (let i = 0; i < done; i++) rows.push(S('2026-12-12 01:20:00', 'fg_daily_done', `s${i}`))
    for (let i = 0; i < copy; i++) rows.push(S('2026-12-12 01:21:00', 'share_copy', `s${i}`))
    for (let i = 0; i < fail; i++) rows.push(S('2026-12-12 01:21:00', 'share_copy_fail', `f${i}`))
    return fgDays(rows, { T: T_A, asOf: AS_OF }).find((x) => x.day === '2026-12-12').alarms
  }

  it('경보 ② start ≥3명·done 0명 → #334 진단표 (경계 2명은 없음, done 1명이면 없음)', () => {
    expect(day(3, 0)).toContain('② #334 진단표')
    expect(day(2, 0)).toEqual([])
    expect(day(3, 1)).toEqual([])
  })

  it('경보 ③ start ≥10명이고 done/start <30% → 핫픽스 검토 (10명 중 2명 20% 빨강, 3명 30%는 없음, 9명은 ③ 아님)', () => {
    expect(day(10, 2)).toContain('③ fencegarden 핫픽스 검토')
    expect(day(10, 3)).toEqual([])
    expect(day(9, 2)).toEqual([])
  })

  it('경보 ③ share_copy_fail > share_copy → 핫픽스 검토(start 수와 무관 — 덜 울리는 쪽으로 읽지 않음), 같으면 없음', () => {
    expect(day(1, 1, 1, 2)).toContain('③ fencegarden 핫픽스 검토')
    expect(day(1, 1, 1, 1)).toEqual([])
  })
})

describe('alarmOne — 경보① T 뒤 48h 안 view ≥1명인데 fg_daily_start 0명 → P0', () => {
  const rows = [S('2026-12-10 23:00:00', 'view', 'v-a')]
  it('48h 미만이면 잠정 Nh, 48h 정각부터 판정', () => {
    expect(alarmOne(rows, { T: T_A, asOf: T_A + 48 * H - 60_000 })).toMatch(/^잠정 47h · /)
    expect(alarmOne(rows, { T: T_A, asOf: T_A + 48 * H })).toMatch(/^P0 /)
  })
  it('창(48h) 뒤 start는 구해 주지 않는다, 창 안 start ≥1명이면 정상, view 0명이면 P0 아님', () => {
    const late = [...rows, S('2026-12-12 22:00:00', 'fg_daily_start', 'v-a')] // T+48h 정각 = 창 밖
    expect(alarmOne(late, { T: T_A, asOf: T_A + 60 * H })).toMatch(/^P0 /)
    const ok = [...rows, S('2026-12-12 21:59:00', 'fg_daily_start', 'v-a')]
    expect(alarmOne(ok, { T: T_A, asOf: T_A + 60 * H })).toMatch(/^정상/)
    expect(alarmOne([], { T: T_A, asOf: T_A + 60 * H })).toMatch(/^판정 불가\(view 0명/)
    expect(alarmOne(rows, { T: null, asOf: T_A })).toBe('판정 불가(미배포)')
  })
})

describe('e3Judge — 게시 시각 뒤 72h 태그 착지 vid ∩ fg_daily_done vid ≥1명(채널별)', () => {
  const AFTER = Date.parse('2026-12-20T03:00:00Z')

  it('[카드 오답 검사] 태그 vid와 done vid가 서로 다른 사람인 가짜 표본 → 0명(미달), 따로 센 수는 각 ≥1', () => {
    const tagRows = [TG('2026-12-13 04:00:00', 'threads-fence', 'v-tag')]
    const fgRows = [S('2026-12-13 05:00:00', 'fg_daily_done', 'v-done'), S('2026-12-13 05:00:00', 'fg_return_d1', 'v-done')]
    const th = e3Judge({ tagRows, fgRows, posted: POSTED, T: T_A, asOf: AFTER }).find((r) => r.tag === 'threads-fence')
    expect(th).toMatchObject({ landed: 1, done: 1, ret: 1, hit: 0 })
    expect(th.verdict).toMatch(/^미달\(0명\)/)
  })

  it('같은 사람이 착지하고 done이면 1명(통과) · n<30이면 표본 부족(방향만)', () => {
    const tagRows = [TG('2026-12-13 04:00:00', 'threads-fence', 'v-a')]
    const fgRows = [S('2026-12-13 04:10:00', 'fg_daily_done', 'v-a')]
    const th = e3Judge({ tagRows, fgRows, posted: POSTED, T: T_A, asOf: AFTER }).find((r) => r.tag === 'threads-fence')
    expect(th.hit).toBe(1)
    expect(th.verdict).toBe('통과(≥1명) · 표본 부족(n<30, 방향만)')
  })

  it('표본 경계: 착지 29명은 표본 부족, 30명은 표본 부족 아님(문턱 그대로)', () => {
    const judge = (n) => {
      const tagRows = Array.from({ length: n }, (_, i) => TG('2026-12-13 04:00:00', 'threads-fence', `v${i}`))
      const fgRows = [S('2026-12-13 04:10:00', 'fg_daily_done', 'v0')]
      return e3Judge({ tagRows, fgRows, posted: POSTED, T: T_A, asOf: AFTER }).find((r) => r.tag === 'threads-fence').verdict
    }
    expect(judge(29)).toBe('통과(≥1명) · 표본 부족(n<30, 방향만)')
    expect(judge(30)).toBe('통과(≥1명)')
  })

  it('창 경계: 게시 분 칸 앞 착지·게시 전 done은 밖, 게시+72h 정각은 밖, 직전 분은 안', () => {
    const post = Date.parse('2026-12-13T03:30:00Z')
    const iso = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19)
    const tagRows = [
      TG(iso(post - 60_000), 'threads-fence', 'v-early'),
      TG(iso(post), 'threads-fence', 'v-in'),
      TG(iso(post + 72 * H - 60_000), 'threads-fence', 'v-last'),
      TG(iso(post + 72 * H), 'threads-fence', 'v-out'),
    ]
    const fgRows = ['v-early', 'v-in', 'v-last', 'v-out'].map((v) => S(iso(post + 72 * H), 'fg_daily_done', v))
    fgRows.push(S(iso(post + 60 * H), 'fg_daily_done', 'v-last'), S(iso(post - 60_000), 'fg_daily_done', 'v-in'))
    const th = e3Judge({ tagRows, fgRows, posted: POSTED, T: T_A, asOf: AFTER }).find((r) => r.tag === 'threads-fence')
    expect(th.landed).toBe(2) // v-in·v-last
    expect(th.done).toBe(1) // v-last(+60h)
    expect(th.hit).toBe(1)
  })

  it("게시 시각 < T(B 배포·원래 게시일)면 '측정 없음(게시 시각 < T)', 미게시는 '측정 없음(미게시)', T 없으면 계측 미배포", () => {
    const r = e3Judge({ tagRows: [], fgRows: [], posted: POSTED, T: T_B, asOf: AFTER })
    expect(r.map((x) => x.verdict)).toEqual(['측정 없음(게시 시각 < T — D-1210-06 ②)', '측정 없음(게시 시각 < T — D-1210-06 ②)'])
    expect(e3Judge({ tagRows: [], fgRows: [], posted: [], T: T_A, asOf: AFTER })[0].verdict).toBe('측정 없음(미게시)')
    expect(e3Judge({ tagRows: [], fgRows: [], posted: POSTED, T: null, asOf: AFTER })[0].verdict).toBe('측정 없음(계측 미배포)')
    expect(E3_TAGS).toEqual(['threads-fence', 'bluesky-fence'])
  })

  it("게시 태그 조회가 실패하면(tagRows = null) 착지 0명으로 '미달'을 내지 않고 측정 없음", () => {
    const r = e3Judge({ tagRows: null, fgRows: [S('2026-12-13 05:00:00', 'fg_daily_done', 'v-a')], posted: POSTED, T: T_A, asOf: AFTER })
    expect(r.map((x) => x.verdict)).toEqual(['측정 없음(게시 태그 조회 실패)', '측정 없음(게시 태그 조회 실패)'])
  })

  it('B에서 대체 날짜(게시 ≥ T)면 측정한다 · 창이 안 끝났으면 잠정 · 창 시작이 8일 조회 밖이면 측정 없음', () => {
    const alt = [{ channel: 'bluesky', at: '2026-12-16T23:00:00Z', url: 'https://quickminigames.site/fence-garden?daily=1&ref=bluesky-fence', status: 'posted' }]
    const tagRows = [TG('2026-12-17 00:00:00', 'bluesky-fence', 'v-a')]
    const fgRows = [S('2026-12-17 00:05:00', 'fg_daily_done', 'v-a')]
    const mid = e3Judge({ tagRows, fgRows, posted: alt, T: T_B, asOf: Date.parse('2026-12-18T00:00:00Z') }).find((r) => r.tag === 'bluesky-fence')
    expect(mid.verdict).toMatch(/^잠정 /)
    const done = e3Judge({ tagRows, fgRows, posted: alt, T: T_B, asOf: Date.parse('2026-12-20T00:00:00Z') }).find((r) => r.tag === 'bluesky-fence')
    expect(done.verdict).toMatch(/^통과/)
    const old = e3Judge({ tagRows, fgRows, posted: alt, T: T_B, asOf: Date.parse('2026-12-25T00:00:00Z') }).find((r) => r.tag === 'bluesky-fence')
    expect(old.verdict).toBe('측정 없음(창 시작이 8일 조회 밖)')
  })
})

describe('fgWeekSection — 절 출력(측정 없음 1줄·vid 원값 0)', () => {
  const AS_OF = Date.parse('2026-12-12T12:00:00Z')

  it('T 없음(#464 미배포 · #467 publicAt 미기입) → 절 머리 + 측정 없음 1줄(경보①·E3 포함), 세트 win이 있어도 표 없음', () => {
    const out = fgWeekSection({ fgRows: [S('2026-12-11 01:00:00', 'win', 'v-secret')], tagRows: [], posted: POSTED, T: null, asOf: AS_OF })
    expect(lines(out)).toEqual([
      FG_HEAD,
      '측정 없음(계측 미배포 — T 미기입: WATCH_SLUGS fence-garden publicAt, #467) · 경보① 판정 불가(미배포) · E3 측정 없음(계측 미배포)',
    ])
  })

  it('T 있는데 T 뒤 fg_* 이벤트 0건 → 측정 없음 1줄(경보① 상태 포함, 48h 지나 view ≥1명이면 P0)', () => {
    const fgRows = [S('2026-12-10 23:00:00', 'view', 'v-secret'), S('2026-12-10 23:01:00', 'win', 'v-secret')]
    const out = fgWeekSection({ fgRows, tagRows: [], posted: POSTED, T: T_A, asOf: T_A + 50 * H })
    const ls = lines(out)
    expect(ls).toHaveLength(2)
    expect(ls[1]).toMatch(/^측정 없음\(T 뒤 fg_\* 이벤트 0건, T\+50h\) · 경보① P0 /)
    expect(out).not.toMatch(/v-secret/)
  })

  it('T 있고 이벤트 있음 → 머리(T·A/B·날짜)·일별 표·경보①·E3 표, vid 원값 0', () => {
    const fgRows = [
      S('2026-12-10 23:00:00', 'view', 'v-secret-1'),
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-secret-1'),
      S('2026-12-11 01:06:00', 'fg_daily_done', 'v-secret-1'),
      S('2026-12-11 01:07:00', 'share_copy', 'v-secret-1'),
    ]
    const tagRows = [TG('2026-12-11 01:00:00', 'hero-new', 'v-secret-1')]
    const out = fgWeekSection({ fgRows, tagRows, posted: POSTED, T: T_A, asOf: AS_OF })
    expect(out).toContain('T = 2026-12-10 22:00 UTC(2026-12-11 07:00 KST) · A · T+38h')
    expect(out).toContain('D-1202-24 판정 2026-12-17·2026-12-24 · #594 창 2026-12-11~2026-12-28·판독 2026-12-29 · E3 스냅숏 2026-12-17·판정 2026-12-20 · D1 유효 2026-12-12부터')
    expect(out).toContain('| 2026-12-11 | D1 부풀림(events.ts:79-86) | 0 | 1 | 1 | 0/0 | 6 (n=1) | 1 | 0 | 1 | — |')
    expect(out).toContain('경보①: 잠정 38h · 정상(start ≥1명)')
    expect(out).toContain('| threads-fence |')
    expect(out).not.toMatch(/v-secret/)
  })

  it('formatUnavailable: 절 머리 + 측정 없음(코드) 1줄', () => {
    expect(lines(formatUnavailable('감시 퍼널 조회 실패'))).toEqual([FG_HEAD, '측정 없음(감시 퍼널 조회 실패)'])
  })
})
