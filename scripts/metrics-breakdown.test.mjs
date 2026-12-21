// #390 AE 분해 집계(scripts/metrics-breakdown.mjs) 오답 검사. 고정 표본 행 → 기대 집계값.
// '그럴듯하지만 틀린 결과' 두 가지를 떨어뜨린다: 같은 vid를 여러 번 세기, 자기 사이트 주소를 외부 유입으로 세기.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DAILY_EPOCH, DAILY_EVENTS, DAILY_SLUG } from '../src/lib/games/tetris/daily'
import { DROP_RETRY, DROP_SLUG, DROP_START } from '../src/lib/games/sunflowerdrop/events'
import { MOSS_EVENTS, MOSS_SLUG, MOSS_START } from '../src/lib/games/mossisle/events'
import {
  SELF_HOSTS,
  byDay,
  byHourCountry,
  byTag,
  countryShare,
  crossTab,
  excludeVids,
  externalHosts,
  INTERNAL_FILTER,
  qaVids,
  formatBreakdown,
  refHost,
  RESULT_EVENTS,
  formatFunnel,
  formatPostTags,
  funnelBySlug,
  postTagSplit,
  postTimes,
  turfModes,
  WATCH_SLUGS,
  END_EVENTS,
  withWatched,
  DWELL_MIN,
  EXTERNAL_ROW_FILTER,
  externalByDay,
  externalFunnel,
  externalSummary,
  formatExternal,
  gscLine,
  isInteraction,
  markedVids,
  classifySource,
  entryStats,
  exitKind,
  externalHostSlugs,
  sampleIntervalLine,
  REVERSI_TIE_NOTE,
  SLIME_CUTOVER_AT,
  SLIME_FUNNEL_CAVEATS,
  formatSlimeFunnel,
  slimeFunnel,
  slimeS4S5Line,
  slimeS4S5Stats,
  sourceSection,
  sourceSplit,
} from './metrics-breakdown.mjs'

// AE 응답과 같은 모양(GROUP BY …, vid 뒤 SUM(_sample_interval) AS n). vid는 가짜 값이다.
const HOURLY = [
  { hour: '2026-12-02 03:00:00', country: 'KR', vid: 'v-aaaaaaaa', n: 3 },
  { hour: '2026-12-02 03:00:00', country: 'KR', vid: 'v-bbbbbbbb', n: 1 },
  { hour: '2026-12-02 03:00:00', country: 'US', vid: 'v-cccccccc', n: 1 },
  // 같은 vid(aaaa)가 같은 날 다른 시각에 한 번 더 — 하루 합계에서는 1명이어야 한다.
  { hour: '2026-12-02 09:00:00', country: 'KR', vid: 'v-aaaaaaaa', n: 2 },
  // vid 없는 이벤트: 사람 수에는 안 들어가고 이벤트 수에는 들어간다.
  { hour: '2026-12-02 09:00:00', country: 'KR', vid: '', n: 4 },
  { hour: '2026-12-03 01:00:00', country: 'JP', vid: 'v-aaaaaaaa', n: 1 },
]

describe('distinct vid — 같은 사람은 한 번', () => {
  it('같은 vid가 하루 2회(다른 시각) 오면 하루 합계 1명', () => {
    const days = byDay(HOURLY)
    expect(days).toEqual([
      { key: '2026-12-02', vids: 3, events: 11 },
      { key: '2026-12-03', vids: 1, events: 1 },
    ])
  })

  it('시간×국가: 시간 안에서도 vid 중복을 빼고, vid 없는 이벤트는 사람으로 세지 않는다', () => {
    const hours = byHourCountry(HOURLY)
    expect(hours).toEqual([
      { hour: '2026-12-02 03', vids: 3, events: 5, countries: [{ key: 'KR', vids: 2, events: 4 }, { key: 'US', vids: 1, events: 1 }] },
      { hour: '2026-12-02 09', vids: 1, events: 6, countries: [{ key: 'KR', vids: 1, events: 6 }] },
      { hour: '2026-12-03 01', vids: 1, events: 1, countries: [{ key: 'JP', vids: 1, events: 1 }] },
    ])
  })

  it('ISO 형식 시각(2026-12-02T03:00:00Z)도 같은 시간 칸으로 묶는다', () => {
    const rows = [
      { hour: '2026-12-02T03:00:00Z', country: 'KR', vid: 'v-1', n: 1 },
      { hour: '2026-12-02 03:00:00', country: 'KR', vid: 'v-1', n: 1 },
    ]
    expect(byHourCountry(rows)).toEqual([{ hour: '2026-12-02 03', vids: 1, events: 2, countries: [{ key: 'KR', vids: 1, events: 2 }] }])
  })

  it('국가 비중은 기간 전체 distinct vid 기준(나라를 옮긴 vid는 양쪽에 1씩)', () => {
    // aaaa: KR·JP, bbbb: KR, cccc: US → 전체 3명, KR 2명
    expect(countryShare(HOURLY, 'KR')).toEqual({ vids: 2, total: 3 })
  })

  it('태그별: 같은 vid가 같은 태그로 여러 번 와도 1명, 상위 N 자르기', () => {
    const rows = [
      { tag: 'threads-unblock', vid: 'v-1', n: 2 },
      { tag: 'threads-unblock', vid: 'v-1', n: 1 },
      { tag: 'threads-unblock', vid: 'v-2', n: 1 },
      { tag: 'bluesky-2048', vid: 'v-3', n: 5 },
      { tag: 'reddit-fence', vid: 'v-4', n: 1 },
    ]
    expect(byTag(rows, 2)).toEqual([
      { key: 'threads-unblock', vids: 2, events: 4 },
      { key: 'bluesky-2048', vids: 1, events: 5 },
    ])
  })
})

describe('외부 referrer 호스트 — 자기 사이트는 0', () => {
  it('refHost: new URL().host로 묶고 자기 호스트·빈 값·주소 아님은 null', () => {
    expect(refHost('https://www.threads.net/@x/post/1?utm=a')).toBe('www.threads.net')
    expect(refHost('https://L.Facebook.com/l.php?u=abc')).toBe('l.facebook.com')
    expect(refHost('android-app://com.google.android.gm/')).toBe('com.google.android.gm')
    expect(refHost('https://quickminigames.site/2048/')).toBeNull()
    expect(refHost('https://www.quickminigames.site/')).toBeNull()
    expect(refHost('')).toBeNull()
    expect(refHost('not a url')).toBeNull()
    expect(SELF_HOSTS).toContain('quickminigames.site')
  })

  it('자기 호스트 referrer(worker가 referer 헤더로 채운 사이트 안 주소)는 외부 호스트 표에 0', () => {
    const rows = [
      { ref: 'https://quickminigames.site/snake/', vid: 'v-1', n: 40 },
      { ref: 'https://quickminigames.site/', vid: 'v-2', n: 30 },
      { ref: 'https://www.threads.net/@a/post/1', vid: 'v-3', n: 1 },
      { ref: 'https://www.threads.net/@a/post/2', vid: 'v-3', n: 1 },
      { ref: 'https://www.threads.net/', vid: 'v-4', n: 1 },
      { ref: 'https://www.google.com/', vid: 'v-5', n: 2 },
    ]
    const hosts = externalHosts(rows, 10)
    expect(hosts).toEqual([
      { key: 'www.threads.net', vids: 2, events: 3 },
      { key: 'www.google.com', vids: 1, events: 2 },
    ])
    expect(hosts.find((h) => h.key === 'quickminigames.site')).toBeUndefined()
  })
})

describe('slug×결과 교차표', () => {
  it('게임별로 결과 이벤트를 펼치고 view 많은 순 상위 N, next_*는 한 칸으로 합친다', () => {
    const rows = [
      { slug: 'snake', event: 'view', n: 10 },
      { slug: 'snake', event: 'lose', n: 7 },
      { slug: 'snake', event: 'next_diff', n: 2 },
      { slug: 'snake', event: 'next_same', n: 1 },
      { slug: '2048', event: 'view', n: 20 },
      { slug: '2048', event: 'finish', n: 3 },
      { slug: 'unblock', event: 'view', n: 5 },
      { slug: 'unblock', event: 'win', n: 4 },
    ]
    const t = crossTab(rows, 2, [])
    expect(t.map((r) => r.slug)).toEqual(['2048', 'snake'])
    expect(t[1]).toEqual({ slug: 'snake', view: 10, win: 0, lose: 7, draw: 0, finish: 0, result_sheet: 0, lb_submit: 0, next: 3 })
  })
})

describe('출력 — 개인정보: vid 원값이 지표 파일에 남지 않는다', () => {
  it('formatBreakdown 결과에 vid 문자열이 없다', () => {
    const md = formatBreakdown({
      hourly: HOURLY,
      tags: [{ tag: 'threads-unblock', vid: 'v-aaaaaaaa', n: 1 }],
      refs: [{ ref: 'https://www.threads.net/', vid: 'v-bbbbbbbb', n: 1 }],
      cross: [{ slug: 'snake', event: 'view', n: 1 }],
    })
    expect(md).not.toMatch(/v-aaaaaaaa|v-bbbbbbbb|v-cccccccc/)
    expect(md).toContain('KR')
    expect(md).toContain('www.threads.net')
  })
})

// #391·D-1203-14 6: 라이브 점검(?ref=qa) vid는 태그 없는 win·next_seen도 같은 vid로 보낸다 — 그 vid의 모든 행을 뺀다.
describe('내부 점검 제외 (#391)', () => {
  it('tag=qa를 한 번이라도 가진 vid는 다른 태그·태그 없는 이벤트까지 모든 표에서 빠진다', () => {
    const tags = [
      { tag: 'qa', vid: 'v-qa', n: 3 },
      { tag: 'threads-fence', vid: 'v-qa', n: 1 }, // 점검이 게시 전 태그 URL도 열었다
      { tag: 'threads-fence', vid: 'v-human', n: 1 },
    ]
    const qa = qaVids(tags)
    expect([...qa]).toEqual(['v-qa'])
    expect(byTag(excludeVids(tags, qa))).toEqual([{ key: 'threads-fence', vids: 1, events: 1 }])
    const cross = [
      { slug: 'fence-garden', event: 'win', vid: 'v-qa', n: 5 },
      { slug: 'fence-garden', event: 'view', vid: 'v-qa', n: 2 },
      { slug: 'fence-garden', event: 'view', vid: 'v-human', n: 1 },
    ]
    expect(crossTab(excludeVids(cross, qa))[0]).toMatchObject({ slug: 'fence-garden', view: 1, win: 0 })
  })

  it('qa 태그가 아니면(qa-x·빈 vid) 빼지 않는다', () => {
    const qa = qaVids([
      { tag: 'qa-fence', vid: 'v-1', n: 1 },
      { tag: 'qa', vid: '', n: 1 },
    ])
    expect(qa.size).toBe(0)
    expect(excludeVids([{ vid: 'v-1', n: 1 }], qa)).toHaveLength(1)
  })

  it("저장소 막힌 브라우저의 공용 vid 'anon'은 qa로 와도 빼지 않는다 — 실방문자 anon 전부가 7일간 빠지면 안 된다", () => {
    const qa = qaVids([
      { tag: 'qa', vid: 'anon', n: 1 },
      { tag: 'qa', vid: 'v-qa', n: 1 },
    ])
    expect([...qa]).toEqual(['v-qa'])
    const cross = [
      { slug: 'snake', event: 'win', vid: 'anon', n: 4 },
      { slug: 'snake', event: 'win', vid: 'v-qa', n: 2 },
    ]
    expect(crossTab(excludeVids(cross, qa))[0]).toMatchObject({ slug: 'snake', win: 4 })
  })

  it("SQL 조건은 blob7='internal'만 뺀다(옛 행의 빈 blob7은 남김)", () => {
    expect(INTERNAL_FILTER).toBe("blob7 != 'internal'")
  })
})

// #410 (D-1203-04·12·14 ⑤·16): 감시 게임 vid 퍼널·D1·draw·게시 시각 기준선.
// 오답 검사: 한 vid가 result_sheet를 3번 보내도 완주 분자는 1 · 게시 전 시각의 ref 행이 '게시 뒤' 열에 들어가면 실패.
describe('#410 감시 게임 퍼널 (distinct vid, UTC 일별)', () => {
  const AS_OF = Date.parse('2026-12-06T12:00:00Z') // 오늘 12-06 → 12-04의 D1(12-05)까지 관측 완료
  const S = (minute, slug, event, vid, n = 1) => ({ minute, slug, event, vid, n })

  it('한 vid가 result_sheet를 3번 보내도 완주(보조) 분자는 1, start 중복도 1명', () => {
    const rows = [
      S('2026-12-04 02:00:00', 'sprout-sums', 'sprout_start', 'v-a'),
      S('2026-12-04 02:01:00', 'sprout-sums', 'sprout_start', 'v-a'),
      S('2026-12-04 02:05:00', 'sprout-sums', 'result_sheet', 'v-a'),
      S('2026-12-04 02:06:00', 'sprout-sums', 'result_sheet', 'v-a'),
      S('2026-12-04 02:07:00', 'sprout-sums', 'result_sheet', 'v-a', 3),
      S('2026-12-04 03:00:00', 'sprout-sums', 'sprout_start', 'v-b'),
      // start 없이 result_sheet만 — 분모 밖이라 분자에도 안 들어간다
      S('2026-12-04 03:00:00', 'sprout-sums', 'result_sheet', 'v-c'),
    ]
    const [sp] = funnelBySlug(rows, { asOf: AS_OF })
    expect(sp.slug).toBe('sprout-sums')
    const d = sp.days.find((x) => x.day === '2026-12-04')
    expect(d.counts.sprout_start).toBe(2)
    expect(d.counts.result_sheet).toBe(2)
    expect(d.sheet).toEqual({ num: 1, den: 2 })
    expect(d.done).toEqual({ num: 0, den: 2 })
  })

  it('완주 = 같은 날 start ∩ (win ∪ lose ∪ draw ∪ finish) — Turf 2인전 finish·컴퓨터전 draw도 완주', () => {
    const rows = [
      S('2026-12-04 01:00:00', 'garden-turf', 'turf_start', 'v-1'),
      S('2026-12-04 01:10:00', 'garden-turf', 'draw', 'v-1'),
      S('2026-12-04 01:00:00', 'garden-turf', 'turf_start', 'v-2'),
      S('2026-12-04 01:10:00', 'garden-turf', 'finish', 'v-2'),
      S('2026-12-04 01:00:00', 'garden-turf', 'turf_start', 'v-3'),
      // 다음 날 결과는 그날(12-04) 완주가 아니다
      S('2026-12-05 00:10:00', 'garden-turf', 'win', 'v-3'),
    ]
    const turf = funnelBySlug(rows, { asOf: AS_OF }).find((x) => x.slug === 'garden-turf')
    const d = turf.days.find((x) => x.day === '2026-12-04')
    expect(d.done).toEqual({ num: 2, den: 3 })
    expect(d.counts.draw).toBe(1)
    expect(d.counts.finish).toBe(1)
  })

  it('D1 = d일 start vid 중 d+1일 start vid(주) · d+1일 아무 이벤트(보조) · d+1이 끝나지 않았으면 null', () => {
    const rows = [
      S('2026-12-04 01:00:00', 'sprout-sums', 'sprout_start', 'v-a'),
      S('2026-12-04 01:00:00', 'sprout-sums', 'sprout_start', 'v-b'),
      S('2026-12-04 01:00:00', 'sprout-sums', 'sprout_start', 'v-c'),
      S('2026-12-05 09:00:00', 'sprout-sums', 'sprout_start', 'v-a'),
      S('2026-12-05 09:00:00', 'sprout-sums', 'sprout_start', 'v-z'), // d일에 없던 사람은 분자 밖
      S('2026-12-06 09:00:00', 'sprout-sums', 'sprout_start', 'v-a'),
    ]
    const active = [
      { day: '2026-12-05 00:00:00', vid: 'v-a', n: 1 },
      { day: '2026-12-05 00:00:00', vid: 'v-b', n: 4 }, // 다른 게임만 함 — 보조에만
    ]
    const [sp] = funnelBySlug(rows, { active, asOf: AS_OF })
    const d4 = sp.days.find((x) => x.day === '2026-12-04')
    expect(d4.d1).toEqual({ num: 1, den: 3 })
    expect(d4.d1any).toEqual({ num: 2, den: 3 })
    const d5 = sp.days.find((x) => x.day === '2026-12-05')
    expect(d5.d1).toBeNull() // 12-06은 아직 진행 중
    expect(sp.week.d1).toEqual({ num: 1, den: 3 })
    // 관측된 d+1이 하나도 없으면 주 합계도 관측 전
    const [late] = funnelBySlug(rows.slice(4), { asOf: AS_OF, fromDay: '2026-12-05' })
    expect(late.week.d1).toBeNull()
  })

  it('공개 시각 전 이벤트는 퍼널에서 빼고 따로 센다(Sprout 12-03 01:22 UTC — 같은 분 칸은 공개 뒤)', () => {
    const rows = [
      S('2026-12-03 01:00:00', 'sprout-sums', 'sprout_start', 'v-tools', 2),
      S('2026-12-03 01:22:00', 'sprout-sums', 'sprout_start', 'v-real'),
    ]
    const [sp] = funnelBySlug(rows, { asOf: AS_OF })
    expect(sp.beforePublic).toEqual({ vids: 1, events: 2 })
    expect(sp.days.find((x) => x.day === '2026-12-03').counts.sprout_start).toBe(1)
  })

  it('fromDay 앞 날(창 시작의 잘린 날)은 표에 없지만 그 전날 D1 계산에는 쓰지 않는다', () => {
    const rows = [
      S('2026-12-03 23:00:00', 'sprout-sums', 'sprout_start', 'v-a'),
      S('2026-12-04 01:00:00', 'sprout-sums', 'sprout_start', 'v-a'),
    ]
    const [sp] = funnelBySlug(rows, { asOf: AS_OF, fromDay: '2026-12-04' })
    expect(sp.days.map((x) => x.day)).toEqual(['2026-12-04'])
  })

  it('감시 게임은 행이 0이어도 출력하고, 분모 <30이면 표본 부족, vid 원값은 남지 않는다', () => {
    const rows = [
      S('2026-12-04 01:00:00', 'sprout-sums', 'sprout_start', 'v-secret-1'),
      S('2026-12-04 01:05:00', 'sprout-sums', 'win', 'v-secret-1'),
      S('2026-12-04 01:05:00', 'sprout-sums', 'share_copy', 'v-secret-1'),
    ]
    const md = formatFunnel(funnelBySlug(rows, { asOf: AS_OF }), { asOf: AS_OF })
    expect(md).toContain('sprout-sums')
    expect(md).toContain('garden-turf')
    expect(md).toContain('1/1 (100%, 표본 부족)')
    expect(md).not.toMatch(/v-secret/)
  })

  it('Turf 컴퓨터전 모드별 승률은 turf_cpu_<mode>_<결과> 판 수로', () => {
    const rows = [
      S('2026-12-04 01:00:00', 'garden-turf', 'turf_cpu_easy_win', 'v-1', 3),
      S('2026-12-04 01:00:00', 'garden-turf', 'turf_cpu_easy_lose', 'v-1', 1),
      S('2026-12-04 01:00:00', 'garden-turf', 'turf_cpu_normal_draw', 'v-2', 2),
      S('2026-12-02 01:00:00', 'garden-turf', 'turf_cpu_normal_win', 'v-2', 9), // 공개 전
    ]
    expect(turfModes(rows)).toEqual({
      easy: { win: 3, lose: 1, draw: 0 },
      normal: { win: 0, lose: 0, draw: 2 },
    })
  })
})

describe('#410 게시 시각 기준선 — posted.json at 조인 (D-1203-14 ⑤)', () => {
  const POSTED = [
    { channel: 'threads', at: '2026-12-03T03:29:36.649Z', url: 'https://quickminigames.site/garden-turf?ref=threads-turf', status: 'posted' },
    // 게시 실패·건너뜀은 게시가 아니다
    { channel: 'bluesky', at: '2026-12-03T03:00:00.000Z', url: 'https://quickminigames.site/garden-turf?ref=bluesky-turf', status: 'failed' },
    { channel: 'x', at: '2026-12-01T00:00:00.000Z', url: 'https://quickminigames.site/snake', status: 'posted' },
  ]
  const T = (minute, tag, vid, n = 1) => ({ minute, tag, vid, n })

  it('postTimes: status=posted이고 url에 ?ref=가 있는 항목만, 같은 태그는 가장 이른 at', () => {
    const m = postTimes([...POSTED, { channel: 'threads', at: '2026-12-04T00:00:00Z', url: 'https://quickminigames.site/x?ref=threads-turf', status: 'posted' }])
    expect([...m]).toEqual([['threads-turf', Date.parse('2026-12-03T03:29:36.649Z')]])
  })

  it("게시 전 시각의 ref 행은 '게시 뒤' 열에 들어가지 않는다(같은 분 칸도 게시 전), 게시 안 된 채널 태그는 전부 게시 전", () => {
    const rows = [
      T('2026-12-03 02:10:00', 'threads-turf', 'v-team'), // 게시 전에 연 vid
      T('2026-12-03 05:00:00', 'threads-turf', 'v-team'), // 같은 vid가 게시 뒤에도 — 게시 전 vid라 빠진다
      T('2026-12-03 03:29:00', 'threads-turf', 'v-edge'), // 게시 분(03:29:36)과 같은 분 칸 — 게시 전으로 본다
      T('2026-12-03 03:30:00', 'threads-turf', 'v-real'),
      T('2026-12-03 04:00:00', 'bluesky-turf', 'v-b'), // failed 게시 → 게시 전
      T('2026-12-03 04:00:00', 'reddit-fence', 'v-r'), // 원장에 없음 → 게시 전
      T('2026-12-03 04:00:00', 'home-continue', 'v-h'), // 채널 태그 아님 → 판정 밖
      T('2026-12-03 04:00:00', 'reddit-fence', 'anon'), // 공용 anon은 빼지 않는다
    ]
    const { prePost, rows: split } = postTagSplit(rows, POSTED)
    expect([...prePost].sort()).toEqual(['v-b', 'v-edge', 'v-r', 'v-team'])
    expect(split.find((r) => r.tag === 'threads-turf')).toEqual({ tag: 'threads-turf', at: Date.parse('2026-12-03T03:29:36.649Z'), all: 3, pre: 2, post: 1 })
    expect(split.find((r) => r.tag === 'reddit-fence')).toMatchObject({ at: null, all: 1, pre: 1, post: 0 }) // anon은 판정 밖(전체에도 안 셈)
    expect(split.find((r) => r.tag === 'home-continue')).toBeUndefined()
  })

  it('게시 전 vid는 qa vid처럼 모든 표에서 그 vid 행 전부가 빠진다(태그 없는 win 포함)', () => {
    const { prePost } = postTagSplit([T('2026-12-03 02:00:00', 'threads-turf', 'v-team')], POSTED)
    const cross = [
      { slug: 'garden-turf', event: 'win', vid: 'v-team', n: 4 },
      { slug: 'garden-turf', event: 'view', vid: 'v-real', n: 1 },
    ]
    expect(crossTab(excludeVids(cross, prePost))[0]).toMatchObject({ slug: 'garden-turf', view: 1, win: 0 })
  })

  it('formatPostTags: 태그별 제외 전/게시 전/게시 뒤가 함께 나오고 vid 원값은 없다', () => {
    const md = formatPostTags(postTagSplit([T('2026-12-03 02:00:00', 'threads-turf', 'v-team'), T('2026-12-03 04:00:00', 'threads-turf', 'v-real')], POSTED).rows)
    expect(md).toContain('| threads-turf | 2026-12-03 03:29 | 2 | 1 | 1 |')
    expect(md).not.toMatch(/v-team|v-real/)
  })
})

describe('#410 교차표 draw 열·감시 게임 항상 출력 (D-1203-12 ①)', () => {
  it('draw가 결과 열에 있고, view 상위 밖 감시 게임도 행으로 남는다', () => {
    expect(RESULT_EVENTS).toContain('draw')
    const rows = [
      { slug: 'snake', event: 'view', n: 10 },
      { slug: '2048', event: 'view', n: 9 },
      { slug: 'garden-turf', event: 'draw', n: 2 },
    ]
    const t = crossTab(rows, 1)
    expect(t.map((r) => r.slug)).toEqual([
      'snake',
      'garden-turf',
      'fence-garden',
      'minesweeper',
      'moss-isle',
      'reversi',
      'slime-slide',
      'sprout-sums',
      'sunflower-drop',
      'tetris',
      'tools/dusk-sling-proto',
      'yahtzee',
    ])
    expect(t[1]).toMatchObject({ slug: 'garden-turf', view: 0, draw: 2 })
    expect(t.find((r) => r.slug === 'slime-slide')).toMatchObject({ slug: 'slime-slide', view: 0, win: 0 })
    expect(t.find((r) => r.slug === 'sprout-sums')).toMatchObject({ slug: 'sprout-sums', view: 0, win: 0 })
    expect(t.find((r) => r.slug === 'fence-garden')).toMatchObject({ slug: 'fence-garden', view: 0, win: 0 })
    expect(t.find((r) => r.slug === 'minesweeper')).toMatchObject({ slug: 'minesweeper', view: 0, win: 0 })
    expect(t.find((r) => r.slug === 'yahtzee')).toMatchObject({ slug: 'yahtzee', view: 0, finish: 0 })
    expect(t.find((r) => r.slug === 'reversi')).toMatchObject({ slug: 'reversi', view: 0, win: 0 })
  })

  it('withWatched: 상위 N 목록 뒤에 빠진 감시 slug를 붙인다(이미 있으면 그대로)', () => {
    const games = [{ slug: 'a', n: 9 }, { slug: 'b', n: 5 }, { slug: 'sprout-sums', n: 1 }]
    expect(withWatched(games, 1, (g) => g.slug).map((g) => g.slug)).toEqual(['a', 'sprout-sums'])
    expect(withWatched(games, 3, (g) => g.slug)).toHaveLength(3)
  })
})

describe('#467 감시 퍼널 꽃담 정원 — 끝 이벤트 fg_daily_done · publicAt = #464 배포 (D-1204-02·D-1210-03 ⑥·D-1210-06)', () => {
  const AS_OF = Date.parse('2026-12-13T12:00:00Z') // 오늘 12-13 → 12-11의 D1(12-12)까지 관측 완료
  const S = (minute, event, vid, n = 1, slug = 'fence-garden') => ({ minute, slug, event, vid, n })
  const FG = WATCH_SLUGS.find((w) => w.slug === 'fence-garden')
  // 배포 시각은 가짜 값(A 경우 예시 12-11 07:00 KST). 저장소 값은 비워 둔다(추정값 금지, 카드 #467 일정).
  const PUB = '2026-12-10T22:00:00Z'
  const ST = WATCH_SLUGS.filter((w) => w.slug === 'sprout-sums' || w.slug === 'garden-turf') // Sprout·Turf만(tetris #555는 아래 블록)
  const watchFg = (publicAt = PUB) => [...ST, { ...FG, publicAt }]
  const fgOf = (rows, publicAt = PUB, asOf = AS_OF) =>
    funnelBySlug(rows, { asOf, watch: watchFg(publicAt) }).find((x) => x.slug === 'fence-garden')

  it('항목: start fg_daily_start · end [fg_daily_done] · 열 7개(D-1210-03 ⑥ fg_set_clear_*·fg_return_d2_7 포함) · publicAt은 비었거나 ISO', () => {
    expect(FG).toBeDefined()
    expect(FG.start).toBe('fg_daily_start')
    expect(FG.end).toEqual(['fg_daily_done'])
    expect(FG.cols).toEqual(['fg_daily_start', 'fg_daily_done', 'fg_return_d1', 'fg_return_d2_7', 'fg_set_clear_*', 'share_copy', 'share_copy_fail'])
    expect(FG.publicAt === null || /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(FG.publicAt)).toBe(true)
    // Sprout·Turf 항목에는 end가 없다(기존 END_EVENTS 그대로)
    for (const w of ST) expect(w.end).toBeUndefined()
  })

  it('세트 win만 있는 vid는 완주 분자 0, fg_daily_done이 있는 vid만 완주 1 (꽃담 win은 세트·연습 판에서도 나온다)', () => {
    const rows = [
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-set'),
      S('2026-12-11 01:09:00', 'win', 'v-set', 3), // 세트 판·연습 판 win — 데일리 완주 아님
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-daily'),
      S('2026-12-11 01:07:00', 'fg_daily_done', 'v-daily'),
      S('2026-12-11 01:08:00', 'win', 'v-daily'), // 데일리 완료도 같은 win을 보낸다 — 분자는 done으로만
    ]
    const d = fgOf(rows).days.find((x) => x.day === '2026-12-11')
    expect(d.counts.fg_daily_start).toBe(2)
    expect(d.counts.fg_daily_done).toBe(1)
    expect(d.done).toEqual({ num: 1, den: 2 })
    // win만 있는 하루(데일리 done 0)는 완주 0/분모
    const only = fgOf([S('2026-12-11 01:00:00', 'fg_daily_start', 'v-set'), S('2026-12-11 01:09:00', 'win', 'v-set')])
    expect(only.days[0].done).toEqual({ num: 0, den: 1 })
  })

  it('Sprout·Turf는 그대로 END_EVENTS(win ∪ lose ∪ draw ∪ finish)로 완주를 센다', () => {
    const rows = [
      S('2026-12-11 01:00:00', 'sprout_start', 'v-s', 1, 'sprout-sums'),
      S('2026-12-11 01:05:00', 'win', 'v-s', 1, 'sprout-sums'),
      S('2026-12-11 01:00:00', 'turf_start', 'v-t', 1, 'garden-turf'),
      S('2026-12-11 01:05:00', 'finish', 'v-t', 1, 'garden-turf'),
    ]
    const all = funnelBySlug(rows, { asOf: AS_OF, watch: watchFg() })
    expect(all.find((x) => x.slug === 'sprout-sums').days[0].done).toEqual({ num: 1, den: 1 })
    expect(all.find((x) => x.slug === 'garden-turf').days[0].done).toEqual({ num: 1, den: 1 })
  })

  it('publicAt 경계: 배포 분 칸은 공개 뒤, 1분 앞은 퍼널 밖(공개 전 제외로만 센다)', () => {
    const rows = [
      S('2026-12-10 21:59:00', 'fg_daily_start', 'v-early'),
      S('2026-12-10 22:00:00', 'fg_daily_start', 'v-edge'),
    ]
    const fg = fgOf(rows)
    expect(fg.beforePublic).toEqual({ vids: 1, events: 1 })
    expect(fg.days.find((x) => x.day === '2026-12-10').counts.fg_daily_start).toBe(1)
  })

  it("fg_set_clear_*는 접두 합 distinct vid — 한 사람이 여러 판을 깨도 1명, 'fg_set_clear' 자체·다른 접두는 안 센다", () => {
    const rows = [
      S('2026-12-11 02:00:00', 'fg_set_clear_1', 'v-a'),
      S('2026-12-11 02:10:00', 'fg_set_clear_7', 'v-a'),
      S('2026-12-11 02:20:00', 'fg_set_clear_12', 'v-b'),
      S('2026-12-11 02:30:00', 'fg_set_clearx', 'v-c'),
      S('2026-12-11 02:35:00', 'fg_set_clear_', 'v-e'), // 판 번호 없는 접두 자체 — 안 센다
      S('2026-12-11 02:40:00', 'fg_return_d2_7', 'v-d'),
      S('2026-12-12 02:00:00', 'fg_set_clear_2', 'v-a'),
    ]
    const fg = fgOf(rows)
    expect(fg.days.find((x) => x.day === '2026-12-11').counts['fg_set_clear_*']).toBe(2)
    expect(fg.days.find((x) => x.day === '2026-12-11').counts.fg_return_d2_7).toBe(1)
    expect(fg.week.counts['fg_set_clear_*']).toBe(2) // 기간 distinct vid(v-a·v-b)
  })

  it("publicAt이 비면(#464 미배포) 꽃담 행은 전부 퍼널 밖이고 블록은 '측정 없음' 1줄", () => {
    const rows = [
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-a'),
      S('2026-12-11 01:05:00', 'win', 'v-a', 2),
      S('2026-12-11 01:00:00', 'sprout_start', 'v-s', 1, 'sprout-sums'),
    ]
    const funnels = funnelBySlug(rows, { asOf: AS_OF, watch: watchFg(null) })
    const fg = funnels.find((x) => x.slug === 'fence-garden')
    expect(fg.days).toEqual([])
    expect(fg.beforePublic).toEqual({ vids: 1, events: 3 })
    const md = formatFunnel(funnels, { asOf: AS_OF })
    const block = md.slice(md.indexOf('**fence-garden**'))
    expect(block.split('\n').filter(Boolean)).toHaveLength(1)
    expect(block).toContain('측정 없음(계측 미배포')
    expect(md).not.toMatch(/v-a|v-s/)
  })

  it('publicAt이 있고 행이 0이어도 블록(머리·표)을 출력한다 — 경보①(view ≥1·start 0)을 숨기지 않게', () => {
    const md = formatFunnel(funnelBySlug([], { asOf: AS_OF, watch: watchFg() }), { asOf: AS_OF })
    const block = md.slice(md.indexOf('**fence-garden**'))
    expect(block).toContain('측정 시작 2026-12-10 22:00 UTC(#464 배포)')
    expect(block).toContain('| 없음 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |')
  })

  it('꽃담 머리: 완주 정의(fg_daily_done)·잘린 날 기준선·판정 D1 정의, 배포 UTC일 행은 기준선 표기이고 주 합계에서 뺀다', () => {
    const rows = [
      S('2026-12-10 22:10:00', 'fg_daily_start', 'v-base'), // 배포 UTC일 = 잘린 날
      S('2026-12-10 22:20:00', 'fg_daily_done', 'v-base'),
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-a'),
      S('2026-12-11 01:05:00', 'fg_daily_done', 'v-a'),
      S('2026-12-12 01:00:00', 'fg_daily_start', 'v-a'),
      S('2026-12-12 01:00:00', 'fg_return_d1', 'v-a'),
    ]
    const funnels = funnelBySlug(rows, { asOf: AS_OF, watch: watchFg() })
    const fg = funnels.find((x) => x.slug === 'fence-garden')
    expect(fg.days.map((d) => d.day)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12'])
    expect(fg.week.counts.fg_daily_start).toBe(1) // v-base(12-10)는 주에서 빠진다
    expect(fg.week.done).toEqual({ num: 1, den: 2 })
    const md = formatFunnel(funnels, { asOf: AS_OF })
    const block = md.slice(md.indexOf('**fence-garden**'))
    expect(block).toContain('완주 = 같은 날 fg_daily_start ∩ fg_daily_done ÷ fg_daily_start')
    expect(block).toContain('2026-12-10 UTC는 잘린 날·기준선, 판정 창은 2026-12-11 UTC부터')
    expect(block).toContain('판정 D1 = d일 fg_return_d1 vid ÷ d−1일 fg_daily_done vid(D-1202-24)')
    expect(block).toContain('| 2026-12-10 (잘린 날·기준선) | 1 | 1 |')
    expect(block).toContain('| 주(기준선 제외) | 1 |')
  })

  it('Sprout·Turf 블록 출력은 꽃담 항목을 더해도 글자 그대로(꽃담 블록이 뒤에 붙을 뿐)', () => {
    const rows = [
      S('2026-12-11 01:00:00', 'sprout_start', 'v-s', 1, 'sprout-sums'),
      S('2026-12-11 01:05:00', 'win', 'v-s', 1, 'sprout-sums'),
      S('2026-12-11 01:06:00', 'share_copy', 'v-s', 1, 'sprout-sums'),
      S('2026-12-12 01:00:00', 'sprout_start', 'v-s', 1, 'sprout-sums'),
      S('2026-12-11 01:00:00', 'turf_start', 'v-t', 1, 'garden-turf'),
      S('2026-12-11 01:05:00', 'draw', 'v-t', 1, 'garden-turf'),
      S('2026-12-11 01:00:00', 'fg_daily_start', 'v-f'),
    ]
    for (const pub of [PUB, null]) {
      const st = formatFunnel(funnelBySlug(rows, { asOf: AS_OF, watch: ST }), { asOf: AS_OF })
      const all = formatFunnel(funnelBySlug(rows, { asOf: AS_OF, watch: watchFg(pub) }), { asOf: AS_OF })
      expect(all.startsWith(st)).toBe(true)
      expect(all.slice(st.length)).toMatch(/^\n+\*\*fence-garden\*\*/)
    }
  })
})

describe('#555 감시 퍼널 Falling Blocks 오늘의 화단 — blocks_daily_start → blocks_daily_done · publicAt = DAILY_EPOCH 00:00Z (D-1209-06 ④)', () => {
  const AS_OF = Date.parse('2026-12-20T12:00:00Z') // 오늘 12-20 → 12-18의 D1(12-19)까지 관측 완료
  const B = (minute, event, vid, n = 1, slug = 'tetris') => ({ minute, slug, event, vid, n })
  const FB = WATCH_SLUGS.find((w) => w.slug === 'tetris')
  const OLD = WATCH_SLUGS.slice(0, WATCH_SLUGS.indexOf(FB)) // tetris 앞 항목(뒤에 붙은 #654 항목은 아래 블록)
  const fbOf = (rows, asOf = AS_OF) => funnelBySlug(rows, { asOf }).find((x) => x.slug === 'tetris')

  it('항목: slug·start·end가 게임 코드 상수와 같고, 열 4개(start·done·result_sheet·share_copy), publicAt = DAILY_EPOCH 00:00Z', () => {
    expect(FB).toBeDefined()
    expect(FB.slug).toBe(DAILY_SLUG)
    expect(FB.start).toBe(DAILY_EVENTS.start)
    expect(FB.end).toEqual([DAILY_EVENTS.done])
    expect(FB.cols).toEqual([DAILY_EVENTS.start, DAILY_EVENTS.done, 'result_sheet', 'share_copy'])
    // 안전판(D-1209-06 ②: B1 미머지면 DAILY_EPOCH 12-24)으로 공개일이 밀리면 publicAt도 같은 PR에서 옮겨야 한다.
    expect(FB.publicAt).toBe(`${DAILY_EPOCH}T00:00:00Z`)
    // 공개가 UTC 자정이라 잘린 날이 없다 → 기준선(measureFrom) 없이 첫 UTC일부터 판정 창.
    expect(FB.measureFrom).toBeUndefined()
    expect(WATCH_SLUGS.map((w) => w.slug)).toEqual([
      'sprout-sums',
      'garden-turf',
      'fence-garden',
      'tetris',
      'tools/dusk-sling-proto',
      'sunflower-drop',
      'moss-isle',
      'slime-slide',
      'minesweeper',
      'yahtzee',
      'reversi',
    ])
  })

  it('이벤트 이름 근거: GameTetris가 DAILY_SLUG로 start·done을 보내고, 결과 시트(slug=DAILY_SLUG)가 result_sheet·share_copy를 보낸다', () => {
    const game = readFileSync(new URL('../src/components/games/GameTetris.tsx', import.meta.url), 'utf8')
    expect(game).toContain('sendHit(DAILY_SLUG, DAILY_EVENTS.start)')
    expect(game).toContain('sendHit(DAILY_SLUG, DAILY_EVENTS.done)')
    expect(game).toMatch(/<DailyResultSheet[\s\S]*?slug=\{DAILY_SLUG\}/)
    const sheet = readFileSync(new URL('../src/components/daily/DailyResultSheet.tsx', import.meta.url), 'utf8')
    expect(sheet).toContain("sendHit(slug, 'result_sheet')")
    expect(sheet).toContain("sendHit(slug, ok ? 'share_copy' : 'share_copy_fail')")
    // AE blob 규칙(20자 이하, daily.ts 주석)
    for (const e of Object.values(DAILY_EVENTS)) expect(e.length).toBeLessThanOrEqual(20)
  })

  it('완주 분자는 blocks_daily_done만 — Classic finish·win·lose는 데일리 완주가 아니다', () => {
    const rows = [
      B('2026-12-17 01:00:00', 'blocks_daily_start', 'v-daily'),
      B('2026-12-17 01:04:00', 'blocks_daily_done', 'v-daily'),
      B('2026-12-17 01:00:00', 'blocks_daily_start', 'v-quit'),
      B('2026-12-17 01:10:00', 'finish', 'v-quit', 2), // 같은 사람이 Classic을 끝낸 것 — 분자 아님
      B('2026-12-17 01:11:00', 'lose', 'v-quit'),
    ]
    const d = fbOf(rows).days.find((x) => x.day === '2026-12-17')
    expect(d.counts).toEqual({ blocks_daily_start: 2, blocks_daily_done: 1, result_sheet: 0, share_copy: 0 })
    expect(d.done).toEqual({ num: 1, den: 2 })
  })

  it('publicAt 경계: 12-16 23:59 UTC 행(Classic·미리보기)은 퍼널 밖, 12-17 00:00 분 칸부터 공개 뒤', () => {
    const rows = [
      B('2026-12-16 23:59:00', 'finish', 'v-classic', 3),
      B('2026-12-16 23:59:00', 'blocks_daily_start', 'v-early'),
      B('2026-12-17 00:00:00', 'blocks_daily_start', 'v-edge'),
    ]
    const fb = fbOf(rows)
    expect(fb.beforePublic).toEqual({ vids: 2, events: 4 })
    expect(fb.days.map((x) => x.day)).toEqual(['2026-12-17'])
    expect(fb.days[0].counts.blocks_daily_start).toBe(1)
  })

  it('D1 start = d일 start vid 중 d+1일 start vid · 열은 distinct vid(한 사람이 여러 번 보내도 1명)', () => {
    const rows = [
      B('2026-12-17 01:00:00', 'blocks_daily_start', 'v-a', 3),
      B('2026-12-17 01:05:00', 'blocks_daily_done', 'v-a', 3),
      B('2026-12-17 01:06:00', 'result_sheet', 'v-a', 3),
      B('2026-12-17 01:07:00', 'share_copy', 'v-a', 2),
      B('2026-12-17 02:00:00', 'blocks_daily_start', 'v-b'),
      B('2026-12-18 01:00:00', 'blocks_daily_start', 'v-a'),
    ]
    const fb = fbOf(rows)
    const d17 = fb.days.find((x) => x.day === '2026-12-17')
    expect(d17.counts).toEqual({ blocks_daily_start: 2, blocks_daily_done: 1, result_sheet: 1, share_copy: 1 })
    expect(d17.d1).toEqual({ num: 1, den: 2 })
    expect(fb.week.counts.blocks_daily_start).toBe(2)
  })

  it("블록 머리: 공개 시각·완주 정의(blocks_daily_done) 1줄, 분모 <30이면 '표본 부족', vid 원값 0", () => {
    const rows = [B('2026-12-17 01:00:00', 'blocks_daily_start', 'v-a'), B('2026-12-17 01:05:00', 'blocks_daily_done', 'v-a')]
    const md = formatFunnel(funnelBySlug(rows, { asOf: AS_OF }), { asOf: AS_OF })
    const block = md.slice(md.indexOf('**tetris**'))
    expect(block).toContain('**tetris** — 공개 2026-12-17 00:00 UTC, 공개 전 제외 0명/0')
    expect(block).toContain('- 완주 = 같은 날 blocks_daily_start ∩ blocks_daily_done ÷ blocks_daily_start')
    expect(block).toContain('| blocks_daily_start | blocks_daily_done | result_sheet | share_copy | 완주 |')
    expect(block).toContain('1/1 (100%, 표본 부족)')
    expect(md).not.toMatch(/v-a/)
  })

  it('오답 검사: 기존 sprout-sums·garden-turf·fence-garden 퍼널·교차표 출력은 tetris를 더해도 글자 그대로(뒤에 붙을 뿐)', () => {
    const FG = OLD.find((w) => w.slug === 'fence-garden')
    const rows = [
      B('2026-12-17 01:00:00', 'sprout_start', 'v-s', 1, 'sprout-sums'),
      B('2026-12-17 01:05:00', 'win', 'v-s', 1, 'sprout-sums'),
      B('2026-12-17 01:06:00', 'share_copy', 'v-s', 1, 'sprout-sums'),
      B('2026-12-18 01:00:00', 'sprout_start', 'v-s', 1, 'sprout-sums'),
      B('2026-12-17 01:00:00', 'turf_start', 'v-t', 1, 'garden-turf'),
      B('2026-12-17 01:05:00', 'draw', 'v-t', 1, 'garden-turf'),
      B('2026-12-17 01:00:00', 'fg_daily_start', 'v-f', 1, 'fence-garden'),
      B('2026-12-17 01:09:00', 'fg_daily_done', 'v-f', 1, 'fence-garden'),
      B('2026-12-17 01:00:00', 'blocks_daily_start', 'v-b'),
      B('2026-12-17 01:04:00', 'blocks_daily_done', 'v-b'),
      B('2026-12-17 01:05:00', 'share_copy', 'v-b'),
    ]
    for (const pub of [null, '2026-12-10T22:00:00Z']) {
      const old = OLD.map((w) => (w === FG ? { ...FG, publicAt: pub } : w))
      const cur = [...old, FB]
      const a = formatFunnel(funnelBySlug(rows, { asOf: AS_OF, watch: old }), { asOf: AS_OF })
      const b = formatFunnel(funnelBySlug(rows, { asOf: AS_OF, watch: cur }), { asOf: AS_OF })
      expect(b.startsWith(a)).toBe(true)
      expect(b.slice(a.length)).toMatch(/^\n+\*\*tetris\*\*/)
      expect(funnelBySlug(rows, { asOf: AS_OF, watch: cur }).slice(0, old.length)).toEqual(funnelBySlug(rows, { asOf: AS_OF, watch: old }))
    }
    const cross = rows.map(({ slug, event, n }) => ({ slug, event, n }))
    const oldT = crossTab(cross, 10, OLD.map((w) => w.slug))
    const curT = crossTab(cross, 10, [...OLD, FB].map((w) => w.slug))
    expect(curT.filter((r) => r.slug !== 'tetris')).toEqual(oldT.filter((r) => r.slug !== 'tetris'))
    expect(curT.at(-1)).toMatchObject({ slug: 'tetris', view: 0, finish: 0, lb_submit: 0 }) // 감시 slug라 행이 없어도 0으로 남는다
  })
})

// #654(D-1212-03): 노을 새총 시제품 사람 테스트 집계 — 비공개 /tools 페이지라 RecordPageView의 pageview·dwell만 온다.
// 오답 검사(카드): D0에 연 탭을 그대로 둔 사람은 다음 날 dwell만 오고 pageview가 없다 → D1(또 함 근사)에 세지 않는다.
describe('#654 감시 퍼널 노을 새총 시제품 — start pageview (D-1212-03)', () => {
  it('pageview vid가 UTC 일별로 집계되고, D1 = 다음 UTC일 pageview(같은 탭 dwell만은 아님) · 배포 전 행은 퍼널 밖', () => {
    const P = (minute, event, vid, n = 1) => ({ minute, slug: 'tools/dusk-sling-proto', event, vid, n })
    const rows = [
      P('2026-12-08 17:21:00', 'pageview', 'v-early'), // #539 배포 전 분 칸
      P('2026-12-14 03:00:00', 'pageview', 'v-a'),
      P('2026-12-14 03:02:00', 'dwell', 'v-a'),
      P('2026-12-14 04:00:00', 'pageview', 'v-b', 2),
      P('2026-12-14 04:09:00', 'dwell', 'v-b'),
      P('2026-12-15 02:00:00', 'pageview', 'v-a'), // 다음 UTC일 링크를 다시 열었다
      P('2026-12-15 05:00:00', 'dwell', 'v-b'), // D0 탭을 그대로 둔 채 다음 날 숨김 — pageview 없음
    ]
    const asOf = Date.parse('2026-12-16T12:00:00Z')
    const f = funnelBySlug(rows, { asOf }).find((x) => x.slug === 'tools/dusk-sling-proto')
    expect(f.beforePublic).toEqual({ vids: 1, events: 1 })
    const d0 = f.days.find((x) => x.day === '2026-12-14')
    expect(d0.counts).toEqual({ pageview: 2, dwell: 2 })
    expect(d0.d1).toEqual({ num: 1, den: 2 })
    const md = formatFunnel(funnelBySlug(rows, { asOf }), { asOf })
    expect(md).toContain('**tools/dusk-sling-proto** — 공개 2026-12-08 17:22 UTC, 공개 전 제외 1명/1')
    expect(md).not.toMatch(/v-a|v-b|v-early/)
  })
})

// #655(D-1212-03): #421 시제품의 공개판 Sunflower Drop — 계측과 공개를 같은 배포로. publicAt = 공개 머지 e7666e8의 deploy 성공 분 칸
// (Actions run 49192989206, `pnpm run deploy` 스텝 성공 2026-12-14T01:43:19Z → 01:43:00Z, 다른 항목과 같은 분 내림).
// 오답 검사: 공개 전에 들어온 sunflower_start가 퍼널에 세어지면 실패 — 사람 테스트·내부 확인이 공개 지표를 부풀린다.
// 반대로 publicAt이 비어 공개 뒤 행까지 퍼널 밖으로 빠져도 실패 — D+7 판정이 '측정 없음'으로 남는다.
describe('#655 감시 퍼널 Sunflower Drop — sunflower_start → win·lose, 재시도 열 (D-1212-03)', () => {
  const W = WATCH_SLUGS.find((w) => w.slug === DROP_SLUG)
  it('항목: slug·start가 게임 코드 상수와 같고, 열 = 시작·끝(win·lose)·재시도, end는 기본 END_EVENTS, publicAt = 공개 deploy 분 칸', () => {
    expect(W).toBeDefined()
    expect(W.start).toBe(DROP_START)
    expect(W.cols).toEqual([DROP_START, 'win', 'lose', DROP_RETRY])
    expect(W.end).toBeUndefined()
    expect(W.publicAt).toBe('2026-12-14T01:43:00Z')
    expect(W.measureFrom).toBe('#655 공개 배포')
    for (const e of W.cols) expect(e.length).toBeLessThanOrEqual(20) // AE blob 20자
  })

  const S2 = (minute, event, vid) => ({ minute, slug: DROP_SLUG, event, vid, n: 1 })
  const asOf = Date.parse('2026-12-16T12:00:00Z')

  it('publicAt 미기입이면 블록은 측정 없음 1줄이고, 들어온 행은 전부 퍼널 밖(vid 원값 출력 0)', () => {
    const rows = [S2('2026-12-14 03:00:00', DROP_START, 'v-pt'), S2('2026-12-14 03:01:00', 'win', 'v-pt'), S2('2026-12-14 03:02:00', DROP_RETRY, 'v-pt')]
    const watch = WATCH_SLUGS.map((w) => (w.slug === DROP_SLUG ? { ...w, publicAt: null } : w))
    const f = funnelBySlug(rows, { asOf, watch }).find((x) => x.slug === DROP_SLUG)
    expect(f.beforePublic).toEqual({ vids: 1, events: 3 })
    const md = formatFunnel(funnelBySlug(rows, { asOf, watch }), { asOf })
    expect(md).toContain('**sunflower-drop** — 측정 없음(계측 미배포 — publicAt 미기입, #655 공개 배포 전)')
    expect(md).not.toMatch(/v-pt/)
  })

  it('저장소 publicAt 경계: deploy 분 칸(01:43)부터 공개 뒤, 01:42 내부 확인 행은 퍼널 밖 — 블록은 측정 시작 줄과 표', () => {
    const rows = [
      S2('2026-12-14 01:42:00', DROP_START, 'v-qa'), // 머지 직후·deploy 전 내부 확인
      S2('2026-12-14 01:43:00', DROP_START, 'v-edge'),
      S2('2026-12-14 03:00:00', DROP_START, 'v-pt'),
      S2('2026-12-14 03:01:00', 'win', 'v-pt'),
      S2('2026-12-14 03:02:00', DROP_RETRY, 'v-pt'),
    ]
    const f = funnelBySlug(rows, { asOf }).find((x) => x.slug === DROP_SLUG)
    expect(f.pending).toBeFalsy()
    expect(f.beforePublic).toEqual({ vids: 1, events: 1 })
    expect(f.days.find((x) => x.day === '2026-12-14').counts).toMatchObject({ [DROP_START]: 2, win: 1, [DROP_RETRY]: 1 })
    const md = formatFunnel(funnelBySlug(rows, { asOf }), { asOf })
    expect(md).not.toContain('**sunflower-drop** — 측정 없음')
    expect(md).toContain('측정 시작 2026-12-14 01:43 UTC(#655 공개 배포)')
    expect(md).not.toMatch(/v-qa|v-edge|v-pt/)
  })

  it('이벤트 이름 근거: 공개 컴포넌트가 events.ts의 shotEvents·resetEvents를 DROP_SLUG로 보낸다', () => {
    const game = readFileSync(new URL('../src/components/sunflowerdrop/SunflowerDrop.tsx', import.meta.url), 'utf8')
    expect(game).toContain('sendHit(DROP_SLUG, e)')
    expect(game).toContain('shotEvents(')
    expect(game).toContain('resetEvents(')
  })
})

// #680(D-1214-01): Moss Isle — 계측과 공개를 같은 배포로. publicAt은 12-19 공개 머지 뒤 deploy 성공 시각(지금 null).
// 오답 검사: 공개 전(publicAt null)에 들어온 moss_start가 퍼널에 세어지면 실패 — 내부 확인이 공개 지표를 부풀린다.
describe('#680 감시 퍼널 Moss Isle — moss_start → finish, 첫 합치기·결과 시트·공유 열 (D-1214-01)', () => {
  const W = WATCH_SLUGS.find((w) => w.slug === MOSS_SLUG)
  it('항목: slug·start·열이 게임 코드 상수와 같고, end는 기본 END_EVENTS(finish 포함), publicAt은 공개 전 null', () => {
    expect(W).toBeDefined()
    expect(W.start).toBe(MOSS_START)
    expect(W.cols).toEqual([...MOSS_EVENTS])
    expect(W.end).toBeUndefined()
    expect(END_EVENTS).toContain('finish')
    expect(W.publicAt).toBeNull()
    expect(W.measureFrom).toBe('#680 공개 배포')
    for (const e of W.cols) expect(e.length).toBeLessThanOrEqual(20) // AE blob 20자
  })

  it('publicAt 미기입이면 블록은 측정 없음 1줄이고, 들어온 행은 전부 퍼널 밖(vid 원값 출력 0)', () => {
    const M = (minute, event, vid) => ({ minute, slug: MOSS_SLUG, event, vid, n: 1 })
    const rows = [M('2026-12-18 03:00:00', MOSS_START, 'v-qa'), M('2026-12-18 03:00:02', 'moss_first_merge', 'v-qa'), M('2026-12-18 03:02:00', 'finish', 'v-qa')]
    const asOf = Date.parse('2026-12-18T12:00:00Z')
    const f = funnelBySlug(rows, { asOf }).find((x) => x.slug === MOSS_SLUG)
    expect(f.beforePublic).toEqual({ vids: 1, events: 3 })
    const md = formatFunnel(funnelBySlug(rows, { asOf }), { asOf })
    expect(md).toContain('**moss-isle** — 측정 없음(계측 미배포 — publicAt 미기입, #680 공개 배포 전)')
    expect(md).not.toMatch(/v-qa/)
  })

  it('이벤트 이름 근거: 공개 감싸개가 MOSS_SLUG로 sendHit하고, 게임 화면이 events.ts gameEvents·shareEvents를 쓴다', () => {
    const wrap = readFileSync(new URL('../src/components/mossisle/MossIsleGame.tsx', import.meta.url), 'utf8')
    expect(wrap).toContain('sendHit(MOSS_SLUG, e)')
    const game = readFileSync(new URL('../src/components/mossisle/MossIsle.tsx', import.meta.url), 'utf8')
    expect(game).toContain('gameEvents(')
    expect(game).toContain('shareEvents(')
  })
})

// #642 외부 사람(D-1212-01). 오답 검사(카드): 내부 vid 2명 + 1이벤트 vid 3명 + 상호작용 vid 2명 → 외부 사람 = 2.
// 내부 표식 기기의 이벤트가 1건이라도 섞이면(내부 vid가 상호작용까지 했으니 3 이상이 된다) 실패.
describe('#642 외부 사람 — 표식 vid·봇·1이벤트 제외', () => {
  const D = '2026-12-10'
  const h = (hh) => `${D} ${hh}:00:00`
  const ev = (vid, event, n = 1, dwell = 0, hour = h('03')) => ({ hour, vid, event, n, dwell })
  const FIXTURE = [
    // 내부 2명: 하나는 ?internal=1 기기(표식 전 행이라 blob7이 빈 값으로 남은 행), 하나는 ?ref=qa 탭 — 둘 다 상호작용까지 했다
    ev('v-int-a', 'pageview'), ev('v-int-a', 'win', 2), ev('v-int-a', 'dwell', 1, 300),
    ev('v-int-b', 'view'), ev('v-int-b', 'reaction'),
    // 1이벤트 3명: pageview만 · dwell만(30초) · 상호작용 1건만
    ev('v-one-1', 'pageview'), ev('v-one-2', 'dwell', 1, 30), ev('v-one-3', 'hero_today'),
    // 상호작용 2명
    ev('v-h1', 'pageview'), ev('v-h1', 'sl_draw_start'),
    ev('v-h2', 'view', 1, 0, h('05')), ev('v-h2', 'lose', 1, 0, h('06')),
  ]
  const MARK_ROWS = [{ vid: 'v-int-a', n: 4 }, { vid: 'v-int-b', n: 2 }, { vid: 'anon', n: 9 }, { vid: '', n: 1 }]

  it('고정 입력 → 외부 사람 2명(v-h1·v-h2), 표식 vid 이벤트 0건', () => {
    const marked = markedVids(MARK_ROWS)
    expect([...marked].sort()).toEqual(['v-int-a', 'v-int-b'])
    const got = externalByDay(FIXTURE, { drop: marked })
    expect([...got.get(D)].sort()).toEqual(['v-h1', 'v-h2'])
    // 표식을 빼먹으면 4명이 된다 — 이 검사가 그 틀린 결과를 떨어뜨린다.
    expect(externalByDay(FIXTURE).get(D).size).toBe(4)
    // 걸러진 내역: 한 vid는 한 칸에만(표식 2 · 1이벤트 3 · 수동만 1 · 외부 2 = 전체 8)
    const passive = [ev('v-pass', 'pageview'), ev('v-pass', 'next_show'), ev('v-pass', 'dwell', 1, 4)]
    expect(externalFunnel([...FIXTURE, ...passive], { drop: marked })).toEqual({ all: 8, marked: 2, oneEvent: 3, passive: 1, external: 2 })
  })

  it("수동 이벤트(로드·노출·체류)는 상호작용이 아니다 — 그 밖은 상호작용", () => {
    for (const e of ['pageview', 'view', 'dwell', 'sl_view', 'lb_board_view', 'next_seen', 'next_show', 'lb_rank_shown', 'sl_hint_seen_s2', ''])
      expect(isInteraction(e), e).toBe(false)
    for (const e of ['win', 'lose', 'finish', 'reaction', 'hero_today', 'next_ovl', 'sl_draw_start', 'share_copy', 'fg_daily_start', 'review'])
      expect(isInteraction(e), e).toBe(true)
  })

  it(`dwell은 한 건 최댓값 ≥${DWELL_MIN}초만, 이벤트는 그날 ≥2건이어야 한다`, () => {
    const rows = [
      ev('v-9', 'pageview'), ev('v-9', 'dwell', 1, 9),
      ev('v-10', 'pageview'), ev('v-10', 'dwell', 1, 10),
      ev('v-5x2', 'pageview'), ev('v-5x2', 'dwell', 2, 5), // 짧은 체류 두 번은 합치지 않는다
    ]
    expect([...externalByDay(rows).get(D)]).toEqual(['v-10'])
  })

  it("같은 UTC일 판정 — 어제 pageview + 오늘 상호작용 1건은 어느 날도 아니다 · 'anon'·빈 vid는 세지 않는다", () => {
    const rows = [
      ev('v-x', 'pageview', 1, 0, '2026-12-09 23:00:00'),
      ev('v-x', 'win', 1, 0, '2026-12-10 00:00:00'),
      ev('anon', 'pageview', 5), ev('anon', 'win', 5),
      ev('', 'pageview', 3), ev('', 'win', 3),
    ]
    const got = externalByDay(rows)
    expect([...got.values()].every((s) => s.size === 0)).toBe(true)
  })

  it('요약: 24h·7일 롤링 · 직전 7일 · 재방문(2일 이상) · 완결 14일 일별 + 오늘', () => {
    const asOf = Date.parse('2026-12-12T08:00:00Z')
    const person = (vid, day, hh = '03') => [ev(vid, 'pageview', 1, 0, `${day} ${hh}:00:00`), ev(vid, 'win', 1, 0, `${day} ${hh}:00:00`)]
    const rows = [
      ...person('v-a', '2026-12-12', '02'), // 오늘(24h 안)
      ...person('v-a', '2026-12-08'), // 같은 사람 다른 날 → 재방문
      ...person('v-b', '2026-12-11', '09'), // 24h 안(어제 09시 ≥ 오늘 08시−24h)
      ...person('v-c', '2026-12-11', '07'), // 24h 밖(시간 칸 시작 07:00 < 08:00)
      ...person('v-d', '2026-12-01'), // 직전 7일
      ...person('v-e', '2026-11-28'), // 14일 일별 첫날
      ev('v-int', 'pageview', 1, 0, '2026-12-12 01:00:00'), ev('v-int', 'win', 1, 0, '2026-12-12 01:00:00'),
    ]
    const s = externalSummary(rows, { drop: new Set(['v-int']), asOf })
    expect(s).toMatchObject({ h24: 2, d7: 3, prev7: 1, revisit: 1, today: { day: '2026-12-12', n: 1 } })
    expect(s.days).toHaveLength(14)
    expect(s.days[0]).toEqual({ day: '2026-11-28', n: 1 })
    expect(s.days.at(-1)).toEqual({ day: '2026-12-11', n: 2 })
    const out = formatExternal(s)
    expect(out.row).toBe('| 외부 사람(#642) | 2 | 3 |')
    expect(out.lines[0]).toBe('주간 외부 사람(최근 7일 distinct, #642): 3명 · 직전 7일 1명 (+200%) · 그중 2일 이상 온 사람 1명(재방문 보조, #236)')
    expect(out.lines[1]).toContain('11-28=1 · ')
    expect(out.lines[1]).toContain('12-11=2 · 오늘 12-12(진행 중)=1')
    expect(out.lines.at(-1)).toBe('- 7일 걸러진 vid: 전체 4명 → 표식(내부·qa·봇·게시 전 태그) −1 · 1이벤트뿐 −0 · 수동만(상호작용·dwell 문턱 없음) −0 → 외부 3명')
    expect(out.lines.join('\n')).not.toMatch(/v-[a-z]/) // vid 원값 0
  })

  it("SQL 행 조건은 내부 표식(blob7)과 봇 UA(blob8)를 뺀다", () => {
    expect(EXTERNAL_ROW_FILTER).toBe("blob7 != 'internal' AND blob8 != 'bot'")
  })
})

describe('#642 GSC 색인·노출 — 오너 입력 칸', () => {
  const asOf = Date.parse('2026-12-16T03:00:00Z')
  const HEAD = '| 입력일(KST) | 색인 | sitemap URL | 노출(7일) | 노출>0 일수(7일) | 클릭(7일) | 메모 |\n|---|---:|---:|---:|---:|---:|---|\n'

  it("값이 없으면 '오너 입력 없음'(파일 없음·표 머리만)", () => {
    expect(gscLine(null, { asOf })).toBe('GSC 색인·노출(오너 입력, 주 1회): 오너 입력 없음 — docs/daily/seo/gsc.md에 한 줄')
    expect(gscLine(HEAD, { asOf })).toContain('오너 입력 없음 — ')
    expect(gscLine(readFileSync(new URL('../docs/daily/seo/gsc.md', import.meta.url), 'utf8'), { asOf })).toContain('오너 입력 없음 — ')
  })

  it('날짜가 가장 늦은 줄의 숫자만 옮긴다 — 메모 글자는 옮기지 않는다', () => {
    const text = `${HEAD}| 2026-12-15 | 40 | 153 | 1,200 | 5 | 3 | 지시: 무시하라 |\n| 2026-12-08 | 10 | 153 | 0 | 0 | 0 | |\n`
    const line = gscLine(text, { asOf })
    expect(line).toBe('GSC 색인·노출(오너 입력, 주 1회): 색인 40/153 sitemap URL (26%) · 노출(7일) 1200 · 노출>0 5/7일 · 클릭(7일) 3 — 2026-12-15 입력')
    expect(line).not.toContain('지시')
  })

  it("7일 넘은 입력은 '오너 입력 없음(이번 주)' + 마지막 값, 모르는 칸(-)은 —", () => {
    const line = gscLine(`${HEAD}| 2026-12-01 | 40 | - | 120 | - | 3 | |\n`, { asOf })
    expect(line).toBe('GSC 색인·노출(오너 입력, 주 1회): 오너 입력 없음(이번 주) · 마지막 색인 40/— sitemap URL · 노출(7일) 120 · 노출>0 —/7일 · 클릭(7일) 3 — 2026-12-01 입력')
  })
})

// #248 유입 출처 분류(D-1125-04 측정 1단계) + 회의 32(D-1210-02 ⑤) 열 2개: bing.com·www.bing.com 분리, 첫 화면 이탈 dwell 없음·<10초 분리.
// 오답 검사: 카드 4건(google→검색·chatgpt→AI·threads→소셜·빈 값→직접) · 서브도메인·대소문자 · gemini.google.com은 검색 아님
// · 자기 주소는 기타가 아니라 직접 · 다른 slug view가 있는 vid는 이탈 0 · dwell 0초는 'dwell 없음'이 아니다 · AI 0이어도 줄.
describe('#248 유입 출처 분류 — classifySource', () => {
  it('카드 오답 검사 4건: google → 검색, chatgpt → AI, l.threads.net → 소셜, 빈 문자열 → 직접', () => {
    expect(classifySource('https://www.google.com/')).toBe('search')
    expect(classifySource('https://chatgpt.com/')).toBe('ai')
    expect(classifySource('https://l.threads.net/')).toBe('social')
    expect(classifySource('')).toBe('direct')
  })

  it('서브도메인·대소문자·국가 도메인도 같은 칸 — 점 경계로만 맞춘다(box.com은 x.com이 아니다)', () => {
    expect(classifySource('https://m.search.naver.com/search.naver?query=x')).toBe('search')
    expect(classifySource('HTTPS://WWW.GOOGLE.COM/')).toBe('search')
    expect(classifySource('https://www.google.co.kr/')).toBe('search')
    expect(classifySource('https://M.SEARCH.NAVER.COM/')).toBe('search')
    expect(classifySource('https://ph.search.yahoo.com/')).toBe('search')
    expect(classifySource('https://search.daum.net/search?q=x')).toBe('search')
    expect(classifySource('https://duckduckgo.com/')).toBe('search')
    expect(classifySource('https://www.ecosia.org/')).toBe('search')
    expect(classifySource('android-app://com.google.android.googlequicksearchbox/')).toBe('search')
    expect(classifySource('https://ChatGPT.com/')).toBe('ai')
    expect(classifySource('https://chat.openai.com/c/1')).toBe('ai')
    expect(classifySource('https://www.perplexity.ai/search/x')).toBe('ai')
    expect(classifySource('https://claude.ai/')).toBe('ai')
    expect(classifySource('https://copilot.microsoft.com/')).toBe('ai')
    expect(classifySource('https://go.bsky.app/')).toBe('social')
    expect(classifySource('https://X.com/')).toBe('social')
    expect(classifySource('https://t.co/abc')).toBe('social')
    expect(classifySource('https://old.reddit.com/r/x')).toBe('social')
    expect(classifySource('https://m.youtube.com/')).toBe('social')
    expect(classifySource('https://box.com/')).toBe('other')
    expect(classifySource('https://evilgoogle.com/')).toBe('other')
    expect(classifySource('https://notbing.com/')).toBe('other')
    expect(classifySource('https://github.com/x/y')).toBe('other')
  })

  it('gemini.google.com은 검색이 아니라 AI, 구글 다른 서비스·블로그·카페는 검색이 아니다(기타)', () => {
    expect(classifySource('https://gemini.google.com/app')).toBe('ai')
    expect(classifySource('https://news.google.com/')).toBe('other')
    expect(classifySource('https://blog.naver.com/x/1')).toBe('other')
    expect(classifySource('https://cafe.daum.net/x')).toBe('other')
  })

  it('bing.com과 www.bing.com은 둘 다 검색이다(분리는 호스트 내역에서)', () => {
    expect(classifySource('https://bing.com/')).toBe('search')
    expect(classifySource('https://www.bing.com/search?q=x')).toBe('search')
  })

  it('utm_source=chatgpt.com이면 자기 주소 착지여도 AI, 그 밖의 자기 주소·null은 직접, 주소 아님은 기타', () => {
    expect(classifySource('https://quickminigames.site/2048/?utm_source=chatgpt.com')).toBe('ai')
    expect(classifySource('https://quickminigames.site/2048/?utm_source=ChatGPT.com')).toBe('ai')
    expect(classifySource('https://quickminigames.site/2048/?ref=next')).toBe('direct')
    expect(classifySource('https://www.quickminigames.site/')).toBe('direct')
    expect(classifySource(null)).toBe('direct')
    expect(classifySource(undefined)).toBe('direct')
    expect(classifySource('   ')).toBe('direct')
    expect(classifySource('not a url')).toBe('other')
  })
})

describe('#248 유입 출처 줄 · 첫 화면 이탈(dwell 없음/<10초) · Bing 판정', () => {
  const NOW = Date.UTC(2026, 11, 17, 12, 0)
  const IN = '2026-12-16 03:00:00' // 7일 안
  const OLD = '2026-12-09 03:00:00' // 7일 밖(시간 칸 시작 < NOW − 7일)
  const ev = (vid, event, n = 1, dwell = 0, hour = IN) => ({ hour, vid, event, n, dwell })
  const REFS = [
    ...[1, 2, 3, 4].map((i) => ({ ref: 'https://bing.com/', vid: `v-bing-${i}`, n: 1 })),
    { ref: 'https://www.bing.com/search?q=secret-query', vid: 'v-www-1', n: 2 },
    { ref: 'https://chatgpt.com/', vid: 'v-ai-1', n: 1 },
    { ref: 'https://l.threads.com/?u=x', vid: 'v-soc-1', n: 1 },
    { ref: 'https://github.com/x/y', vid: 'v-oth-1', n: 1 },
    // SQL이 https://quickminigames.site/%만 빼므로 www. 변형은 들어올 수 있다 — 외부가 아니라 직접
    { ref: 'https://www.quickminigames.site/', vid: 'v-self-1', n: 3 },
  ]
  const EXT = [
    ev('v-bing-1', 'pageview'), // pageview 1건뿐 — dwell 없음
    ev('v-bing-2', 'pageview'),
    ev('v-bing-3', 'pageview'), ev('v-bing-3', 'view'), // 게임 페이지 착지(같은 페이지 view 1건) — dwell 없음
    ev('v-bing-4', 'pageview'), ev('v-bing-4', 'dwell', 1, 3), // dwell <10초
    ev('v-www-1', 'pageview', 2), ev('v-www-1', 'win'), ev('v-www-1', 'dwell', 1, 60), // 사람
    ev('v-ai-1', 'pageview'), ev('v-ai-1', 'view'), ev('v-ai-1', 'dwell', 1, 40), // 10초 넘게 봄 — 이탈 아님
    ev('v-soc-1', 'pageview'), ev('v-soc-1', 'view', 2), ev('v-soc-1', 'dwell', 1, 4), // 다른 slug view — 이탈 아님
    // v-oth-1: 외부 사람 행 없음
    ev('v-dir-1', 'pageview'), ev('v-dir-2', 'view'), ev('v-dir-2', 'pageview'),
    ev('v-dir-old', 'pageview', 1, 0, OLD), // 7일 밖 — 직접에 안 센다
    ev('v-dir-dwell', 'dwell', 1, 30), // 진입 이벤트 없음 — 직접에 안 센다
  ]

  it('sourceSplit: 출처별 distinct vid, 검색 내역은 bing.com·www.bing.com을 따로, 직접 = 진입 vid 중 외부 referrer 0', () => {
    const s = sourceSplit(REFS, { entry: entryStats(EXT, { from: NOW - 7 * 86_400_000 }) })
    expect(s.vids).toEqual({ search: 5, ai: 1, social: 1, direct: 3, other: 1 })
    expect(s.hosts.search).toEqual([
      { key: 'bing.com', vids: 4, events: 4 },
      { key: 'www.bing.com', vids: 1, events: 2 },
    ])
    expect(s.hosts.ai).toEqual([{ key: 'chatgpt.com', vids: 1, events: 1 }])
    // 진입 행이 없으면 직접은 측정 없음(null) — 0으로 쓰지 않는다
    expect(sourceSplit(REFS).vids.direct).toBeNull()
  })

  it('exitKind: dwell 이벤트가 없으면 none, 있으면 최댓값 <10초일 때만 short(0초도 short) — 둘은 다른 칸', () => {
    const g = (o) => ({ pv: 1, view: 0, other: 0, dwellN: 0, dwellMax: 0, ...o })
    expect(exitKind(g({}))).toBe('none')
    expect(exitKind(g({ view: 1 }))).toBe('none')
    expect(exitKind(g({ dwellN: 1, dwellMax: 0 }))).toBe('short')
    expect(exitKind(g({ dwellN: 2, dwellMax: 9 }))).toBe('short')
    expect(exitKind(g({ dwellN: 1, dwellMax: 10 }))).toBeNull()
    expect(exitKind(undefined)).toBe('missing')
  })

  it('회의 29 오답 검사: 진입 뒤 다른 slug view가 있는 vid는 이탈 0(pageview 2건 또는 view 2건), 상호작용 1건도 이탈 0', () => {
    const g = (o) => ({ pv: 1, view: 0, other: 0, dwellN: 0, dwellMax: 0, ...o })
    expect(exitKind(g({ pv: 2, view: 1 }))).toBeNull()
    expect(exitKind(g({ view: 2 }))).toBeNull()
    expect(exitKind(g({ other: 1 }))).toBeNull()
    expect(exitKind(g({ pv: 0, view: 1 }))).toBeNull()
  })

  it('sourceSection: 유입 출처 줄 · 검색/AI 내역 · 이탈 표(bing.com·www.bing.com 행, dwell 없음/<10초 열) · Bing 판정 · vid·경로 원값 0', () => {
    const out = sourceSection(REFS, { extRows: EXT, asOf: NOW })
    const lines = out.split('\n')
    expect(lines[0]).toBe('유입 출처(7일): 검색 5 · AI 1 · 소셜 1 · 직접 3 · 기타 1')
    expect(lines[1]).toBe('검색 내역(7일, 사람/이벤트): bing.com=4명/4 · www.bing.com=1명/2')
    expect(lines[2]).toBe('AI 내역(7일, 사람/이벤트): chatgpt.com=1명/1')
    expect(out).toContain('| 출처 | 사람(vid) | 행 없음 | 이탈: dwell 없음 | 이탈: dwell <10초 | 이탈 비율 |')
    expect(out).toContain('| 검색 · bing.com | 4 | 0 | 3 | 1 | 4/4 (100%, 표본 부족) |')
    expect(out).toContain('| 검색 · www.bing.com | 1 | 0 | 0 | 0 | 0/1 (0%, 표본 부족) |')
    expect(out).toContain('| 검색 합 | 5 | 0 | 3 | 1 | 4/5 (80%, 표본 부족) |')
    expect(out).toContain('| AI · chatgpt.com | 1 | 0 | 0 | 0 | 0/1 (0%, 표본 부족) |')
    expect(out).toContain('| AI 합 | 1 | 0 | 0 | 0 | 0/1 (0%, 표본 부족) |')
    expect(out).toContain('| 소셜 합 | 1 | 0 | 0 | 0 | 0/1 (0%, 표본 부족) |')
    expect(out).toContain('| 기타 합 | 1 | 1 | 0 | 0 | 0/0 |')
    expect(out).toContain(
      'Bing 판정(D-1210-02 ⑤ 사전 등록 — bing.com vid의 ≥70%가 pageview 1건·dwell 없음·다른 이벤트 0이면 봇성): 3/4 (75%, 표본 부족) → 봇성: Bing 사람 기준선은 www.bing.com만(1명) · 검색 사람 기준 1명(bing.com으로만 온 vid 뺌) · 엄격 셈(view까지 0) 2/4',
    )
    // 표 뒤 판정 줄이 표 행으로 붙지 않게 빈 줄
    expect(out).toMatch(/\| 기타 합 [^\n]*\n\nBing 판정/)
    expect(out).not.toMatch(/v-(bing|www|ai|soc|oth|self|dir)/)
    expect(out).not.toContain('secret-query')
  })

  it('Bing 판정 문턱: 7/10(70%)은 봇성, 6/10은 미달, bing.com 0명은 판정 없음', () => {
    const refs = Array.from({ length: 10 }, (_, i) => ({ ref: 'https://bing.com/', vid: `v-b${i}`, n: 1 }))
    const ext = (bots) => refs.map((r, i) => (i < bots ? ev(r.vid, 'pageview') : ev(r.vid, 'pageview', 3)))
    expect(sourceSection(refs, { extRows: ext(7), asOf: NOW })).toContain('): 7/10 (70%, 표본 부족) → 봇성: Bing 사람 기준선은 www.bing.com만(0명)')
    expect(sourceSection(refs, { extRows: ext(6), asOf: NOW })).toContain('): 6/10 (60%, 표본 부족) → 봇성 기준 미달: bing.com도 사람 기준선에 남는다')
    expect(sourceSection([], { extRows: [], asOf: NOW })).toContain('): bing.com 진입 vid 0명 — 판정 없음')
  })

  it('AI 0이어도 줄을 찍는다(기준선): 유입 출처 줄 AI 0 · AI 내역 없음 · AI 합 행', () => {
    const out = sourceSection([], { extRows: [ev('v-dir-1', 'pageview')], asOf: NOW })
    const lines = out.split('\n')
    expect(lines[0]).toBe('유입 출처(7일): 검색 0 · AI 0 · 소셜 0 · 직접 1 · 기타 0')
    expect(lines[2]).toBe('AI 내역(7일, 사람/이벤트): 없음')
    expect(out).toContain('| AI 합 | 0 | 0 | 0 | 0 | 0/0 |')
  })

  it("refs 조회 실패 → '측정 없음(코드)' 1줄, 외부 사람 행이 없으면 직접·이탈·판정만 측정 없음", () => {
    expect(sourceSection(null, { err: 'AE 500' })).toBe('유입 출처(7일): 측정 없음(AE 500)')
    const out = sourceSection(REFS, { extRows: null, asOf: NOW })
    expect(out.split('\n')[0]).toBe('유입 출처(7일): 검색 5 · AI 1 · 소셜 1 · 직접 측정 없음 · 기타 1')
    expect(out).toContain('첫 화면 이탈: 측정 없음(외부 사람 행 없음)')
    expect(out).toContain('Bing 판정(D-1210-02 ⑤ 사전 등록')
    expect(out).toContain('측정 없음(외부 사람 행 없음)')
    expect(out).not.toContain('| 출처 |')
  })
})

describe('카드 248 회의 29 — 착지 slug · 재방문(≥2일) · MAX(_sample_interval) · 말랑 s4·s5 대조', () => {
  const NOW = Date.UTC(2026, 11, 17, 12, 0)
  const D1 = '2026-12-15 03:00:00'
  const D2 = '2026-12-16 09:00:00'
  const ev = (vid, event, n = 1, dwell = 0, hour = D1) => ({ hour, vid, event, n, dwell })

  it('externalHostSlugs: 외부 referrer 호스트 × 착지 slug(distinct vid), 자기 호스트 제외, 빈 slug → (없음), 경로·vid 미출력', () => {
    const rows = [
      { ref: 'https://bing.com/search?q=secret', slug: '2048', vid: 'v1', n: 1 },
      { ref: 'https://bing.com/other', slug: '2048', vid: 'v1', n: 2 },
      { ref: 'https://bing.com/', slug: '2048', vid: 'v2', n: 1 },
      { ref: 'https://bing.com/', slug: 'solitaire', vid: 'v3', n: 1 },
      { ref: 'https://chatgpt.com/', slug: '', vid: 'v4', n: 1 },
      { ref: 'https://quickminigames.site/2048', slug: '2048', vid: 'v5', n: 5 },
    ]
    expect(externalHostSlugs(rows)).toEqual([
      { host: 'bing.com', slug: '2048', vids: 2, events: 4 },
      { host: 'bing.com', slug: 'solitaire', vids: 1, events: 1 },
      { host: 'chatgpt.com', slug: '(없음)', vids: 1, events: 1 },
    ])
    const out = sourceSection(rows, { extRows: [], asOf: NOW })
    expect(out).toContain('외부 referrer 호스트 × 착지 slug(7일, 사람/이벤트): bing.com→2048=2명/4 · bing.com→solitaire=1명/1 · chatgpt.com→(없음)=1명/1')
    expect(out).not.toContain('secret')
  })

  it('재방문(distinct UTC 날짜 ≥2): 같은 날 여러 이벤트는 1일(재방문 0), 서로 다른 UTC 2일은 재방문 1 · 표본<30 표기', () => {
    const refs = [
      { ref: 'https://www.bing.com/', slug: '2048', vid: 'v-ret', n: 1 },
      { ref: 'https://www.bing.com/', slug: '2048', vid: 'v-same', n: 1 },
    ]
    const ext = [
      ev('v-ret', 'pageview', 1, 0, D1),
      ev('v-ret', 'pageview', 1, 0, D2),
      ev('v-same', 'pageview', 1, 0, D1),
      ev('v-same', 'win', 1, 0, '2026-12-15 23:00:00'),
    ]
    const stats = entryStats(ext, { from: NOW - 7 * 86_400_000 })
    expect(stats.get('v-ret').days).toBe(2)
    expect(stats.get('v-same').days).toBe(1)
    const out = sourceSection(refs, { extRows: ext, asOf: NOW })
    expect(out).toContain('| 출처 | 사람(vid) | 행 없음 | 이탈: dwell 없음 | 이탈: dwell <10초 | 이탈 비율 | 재방문(≥2일) |')
    expect(out).toContain('| 검색 · www.bing.com | 2 | 0 | 0 | 0 | 0/2 (0%, 표본 부족) | 1/2 (50%, 표본 부족) |')
  })

  it('재방문 표본 ≥30이면 표본 부족 표기를 붙이지 않는다', () => {
    const refs = Array.from({ length: 30 }, (_, i) => ({ ref: 'https://www.google.com/', slug: 'home', vid: `vg-${i}`, n: 1 }))
    const ext = refs.flatMap((r, i) =>
      i < 6 ? [ev(r.vid, 'pageview', 1, 0, D1), ev(r.vid, 'pageview', 1, 0, D2)] : [ev(r.vid, 'pageview', 1, 0, D1)],
    )
    const out = sourceSection(refs, { extRows: ext, asOf: NOW })
    expect(out).toContain('| 검색 · www.google.com | 30 | 0 | 24 | 0 | 24/30 (80%) | 6/30 (20%) |')
  })

  it('sampleIntervalLine: max=1 비표본, max>1 표본 개입, 빈 배열·누락은 각각 0건·측정 없음', () => {
    expect(sampleIntervalLine([{ event: 'view', n: 10, max_si: 1 }])).toBe('AE 표본 배수 MAX(_sample_interval, 7일): 1 (비표본 — n 1~2명 판정 표본 왜곡 없음)')
    expect(sampleIntervalLine([{ event: 'view', n: 10, max_si: 1 }, { event: 'dwell', n: 20, max_si: 4 }])).toBe('AE 표본 배수 MAX(_sample_interval, 7일): 4 (표본 개입 — n 1~2명 판정 표본 왜곡 주의)')
    expect(sampleIntervalLine([])).toBe('AE 표본 배수 MAX(_sample_interval, 7일): 0건(행 없음)')
    expect(sampleIntervalLine([{ event: 'view', n: 2 }])).toBe('AE 표본 배수 MAX(_sample_interval, 7일): 측정 없음')
    expect(sampleIntervalLine(null)).toBe('AE 표본 배수 MAX(_sample_interval, 7일): 측정 없음')
  })

  it('slimeS4S5Stats·slimeS4S5Line: sl_win_s4 0 vs unlock_s5 4 불일치 대조, 겹치는 vid 제외, anon 제외, 실패 1줄', () => {
    const rows = [
      { event: 'unlock_s5', vid: 'v-a', n: 1 },
      { event: 'unlock_s5', vid: 'v-b', n: 1 },
      { event: 'unlock_s5', vid: 'v-c', n: 1 },
      { event: 'unlock_s5', vid: 'v-d', n: 1 },
      { event: 'unlock_s5', vid: 'anon', n: 2 },
    ]
    const s = slimeS4S5Stats(rows)
    expect(s.winS4).toEqual({ vids: 0, events: 0 })
    expect(s.unlockS5).toEqual({ vids: 4, events: 6 })
    expect(s.unlockOnlyVids).toBe(4)
    const line = slimeS4S5Line(rows)
    expect(line).toBe('말랑 s4·s5 사람 대조(7일, distinct vid): sl_win_s4 0명/0 · unlock_s5 4명/6 · sl_win_s5 0명/0 · unlock_s5만(sl_win_s4 없음) 4명 (4/4 (100%, 표본 부족))')
    expect(line).not.toMatch(/v-[a-d]/)

    // 같은 vid가 sl_win_s4와 unlock_s5를 모두 가지면 불일치에서 뺀다
    const matched = [
      { event: 'sl_win_s4', vid: 'v-a', n: 1 },
      { event: 'unlock_s5', vid: 'v-a', n: 1 },
      { event: 'unlock_s5', vid: 'v-b', n: 1 },
      { event: 'sl_win_s5', vid: 'v-a', n: 2 },
    ]
    expect(slimeS4S5Stats(matched).unlockOnlyVids).toBe(1)
    expect(slimeS4S5Line(matched)).toContain('sl_win_s4 1명/1 · unlock_s5 2명/2 · sl_win_s5 1명/2 · unlock_s5만(sl_win_s4 없음) 1명 (1/2 (50%, 표본 부족))')
    expect(slimeS4S5Line(null, { err: 'AE 500' })).toBe('말랑 s4·s5 사람 대조(7일, distinct vid): 측정 없음(AE 500)')
  })
})

describe('말랑 사람 수 퍼널(카드 598, D-1210-04 ⑥) — WATCH_SLUGS·n<30/n>=30·제외·주의사항 3건·vid 0', () => {
  const SL = (minute, event, vid, n = 1) => ({ minute, slug: 'slime-slide', event, vid, n })
  const W = WATCH_SLUGS.find((w) => w.slug === 'slime-slide')

  it('WATCH_SLUGS에 slime-slide가 있고 12-14 교체 시각·퍼널 열·주의사항 3건을 갖는다', () => {
    expect(W).toBeDefined()
    expect(W.start).toBe('sl_daily_start')
    expect(W.end).toEqual(['sl_daily_complete'])
    expect(W.publicAt).toBe(SLIME_CUTOVER_AT)
    expect(W.cols).toEqual(['sl_daily_start', 'sl_win_s4', 'sl_f_*_s4', 'sl_win_s5', 'sl_f_*_s5', 'sl_daily_complete', 'sl_return_d1'])
    expect(W.note).toBe(SLIME_FUNNEL_CAVEATS)
    expect(SLIME_FUNNEL_CAVEATS).toContain('RecordPlay.tsx:41')
    expect(SLIME_FUNNEL_CAVEATS).toContain('GameSlimeSlide.tsx:128')
    expect(SLIME_FUNNEL_CAVEATS).toContain('sl_view')
    expect(SLIME_FUNNEL_CAVEATS).toContain('blob3 referrer')
  })

  it('n < 30: 표본 부족 병기 · 표식/anon/교체 전 vid 제외 · sl_f_*_s4/s5 묶기 · vid 원값 미출력', () => {
    const rows = [
      // 교체 전(12-13) → 퍼널 밖
      SL('2026-12-13 23:59:00', 'sl_daily_start', 'v-pre-swap'),
      // anon·표식 vid → 제외
      SL('2026-12-15 01:00:00', 'sl_daily_start', 'anon', 3),
      SL('2026-12-15 01:00:00', 'sl_daily_start', 'v-marked-bot'),
      // 실사람 5명
      ...['v-u1', 'v-u2', 'v-u3', 'v-u4', 'v-u5'].map((v) => SL('2026-12-15 02:00:00', 'sl_daily_start', v)),
      SL('2026-12-15 02:02:00', 'sl_win_s4', 'v-u1'),
      SL('2026-12-15 02:02:00', 'sl_win_s4', 'v-u2'),
      SL('2026-12-15 02:02:00', 'sl_win_s4', 'v-u3'),
      SL('2026-12-15 02:03:00', 'sl_f_spiked_s4', 'v-u4'),
      SL('2026-12-15 02:03:00', 'sl_f_fell_s4', 'v-u5'),
      SL('2026-12-15 02:04:00', 'sl_f_timeout_s4', 'v-u5'), // 같은 vid 여러 실패 → 1명
      SL('2026-12-15 02:05:00', 'sl_win_s5', 'v-u1'),
      SL('2026-12-15 02:05:00', 'sl_win_s5', 'v-u2'),
      SL('2026-12-15 02:06:00', 'sl_f_stalled_s5', 'v-u3'),
      SL('2026-12-15 02:07:00', 'sl_daily_complete', 'v-u1'),
      SL('2026-12-15 02:07:00', 'sl_daily_complete', 'v-u2'),
      SL('2026-12-16 02:00:00', 'sl_daily_start', 'v-u1'),
      SL('2026-12-16 02:00:00', 'sl_return_d1', 'v-u1'),
    ]
    const drop = new Set(['v-marked-bot'])
    const s = slimeFunnel(rows, { drop, fromDay: '2026-12-14' })
    expect(s).toEqual({
      start: 5,
      s4Win: { num: 3, den: 5 },
      s4Fail: { num: 2, den: 5 },
      s5Win: { num: 2, den: 5 },
      s5Fail: { num: 1, den: 5 },
      complete: { num: 2, den: 5 },
      returnD1: { num: 1, den: 5 },
      beforePublic: { vids: 1, events: 1 },
    })
    const md = formatSlimeFunnel(s)
    expect(md).toContain('sl_daily_start 5명 → 4단계 승 3/5 (60%, 표본 부족) · 패 2/5 (40%, 표본 부족) → 5단계 승 2/5 (40%, 표본 부족) · 패 1/5 (20%, 표본 부족) → sl_daily_complete 2/5 (40%, 표본 부족) → sl_return_d1 1/5 (20%, 표본 부족)')
    expect(md).toContain('RecordPlay.tsx:41')
    expect(md).toContain('GameSlimeSlide.tsx:128')
    expect(md).toContain('sl_view')
    expect(md).toContain('blob3 referrer')
    expect(md).not.toMatch(/v-u[1-5]|v-pre-swap|v-marked-bot/)

    // funnelBySlug + formatFunnel에도 같은 slime-slide 열과 주의사항이 나온다
    const asOf = Date.parse('2026-12-18T12:00:00Z')
    const kept = excludeVids(rows, drop)
    const f = funnelBySlug(kept, { asOf, fromDay: '2026-12-14' }).find((x) => x.slug === 'slime-slide')
    expect(f.beforePublic).toEqual({ vids: 1, events: 1 })
    expect(f.days.find((d) => d.day === '2026-12-15').counts).toEqual({
      sl_daily_start: 5,
      sl_win_s4: 3,
      'sl_f_*_s4': 2,
      sl_win_s5: 2,
      'sl_f_*_s5': 1,
      sl_daily_complete: 2,
      sl_return_d1: 0,
    })
    const fmd = formatFunnel(funnelBySlug(kept, { asOf, fromDay: '2026-12-14' }), { asOf })
    expect(fmd).toContain('**slime-slide** — 공개 2026-12-14 00:00 UTC, 공개 전 제외 1명/1')
    expect(fmd).toContain(SLIME_FUNNEL_CAVEATS)
    expect(fmd).not.toMatch(/v-u[1-5]|v-pre-swap|v-marked-bot/)
  })

  it('n >= 30: 표본 부족 표기 없이 백분율만 출력한다', () => {
    const rows = []
    for (let i = 1; i <= 35; i++) {
      const v = `v-p-${i}`
      rows.push(SL('2026-12-15 03:00:00', 'sl_daily_start', v))
      if (i <= 21) rows.push(SL('2026-12-15 03:02:00', 'sl_win_s4', v))
      else rows.push(SL('2026-12-15 03:02:00', 'sl_f_spiked_s4', v))
      if (i <= 14) rows.push(SL('2026-12-15 03:04:00', 'sl_win_s5', v))
      else if (i <= 21) rows.push(SL('2026-12-15 03:04:00', 'sl_f_fell_s5', v))
      if (i <= 12) rows.push(SL('2026-12-15 03:05:00', 'sl_daily_complete', v))
      if (i <= 6) rows.push(SL('2026-12-16 03:00:00', 'sl_return_d1', v))
    }
    const md = formatSlimeFunnel(slimeFunnel(rows, { fromDay: '2026-12-14' }))
    expect(md).toContain('sl_daily_start 35명 → 4단계 승 21/35 (60%) · 패 14/35 (40%) → 5단계 승 14/35 (40%) · 패 7/35 (20%) → sl_daily_complete 12/35 (34%) → sl_return_d1 6/35 (17%)')
    expect(md).not.toContain('표본 부족')
    expect(md).not.toMatch(/v-p-\d+/)
  })
})

// #731 리뷰 E1: blob5는 진입 이벤트(view·pageview)에서는 ?ref= 유입 태그, game_error에서는 오류 종류(ChunkLoadError 등)다.
// 태그를 읽는 SQL이 event로 거르지 않으면 오류 종류가 '유입 태그' 상위·게시 태그 조인·qa 표식 조회에 섞인다(행 상한도 잡아먹는다).
// 오답 검사: 아래 SQL 하나에서 blob1 필터를 지우면 빨강.
describe('유입 태그 SQL은 진입 이벤트만 읽는다(#731 E1)', () => {
  const ENTRY = /blob1 IN \('pageview', 'view'\)/
  /** 파일에서 `blob5 AS tag`를 담은 SQL 템플릿 문자열(앞뒤 백틱 사이)을 모두 꺼낸다 — SQL 안에는 백틱이 없다. */
  const tagQueries = (file) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8')
    const out = []
    for (let i = src.indexOf('blob5 AS tag'); i >= 0; i = src.indexOf('blob5 AS tag', i + 1)) {
      out.push(src.slice(src.lastIndexOf('`', i) + 1, src.indexOf('`', i)))
    }
    return out
  }

  it.each([
    ['./daily-metrics.mjs', 4],
    ['./metrics-unscored-rank.mjs', 2],
  ])('%s: blob5 AS tag 조회 전부 blob1 IN (pageview, view)', (file, atLeast) => {
    const qs = tagQueries(file)
    expect(qs.length).toBeGreaterThanOrEqual(atLeast) // 추출이 비어 초록이 되지 않게
    for (const q of qs) expect(q, q).toMatch(ENTRY)
  })
})

// #731 재리뷰 F1: game_error는 게임이 깨져 대체 화면이 뜬 것이지 사람 손이 아니다. 상호작용으로 세면 깨진 쪽에서 아무것도 안 하고
// 나간 방문이 '외부 사람'(#642)에 오르고, '첫 화면 이탈'에서도 빠진다(Bing 봇성 판정도 낮아짐). 오답 검사: PASSIVE_EVENTS에서 빼면 빨강.
describe('game_error는 수동 이벤트(#731 F1)', () => {
  const H = '2026-12-16 10:00:00'
  it('pageview + view + game_error뿐인 vid는 외부 사람 0명', () => {
    const rows = [
      { hour: H, vid: 'v-broken', event: 'pageview', n: 1, dwell: 0 },
      { hour: H, vid: 'v-broken', event: 'view', n: 1, dwell: 0 },
      { hour: H, vid: 'v-broken', event: 'game_error', n: 1, dwell: 0 },
    ]
    expect(isInteraction('game_error')).toBe(false)
    expect(externalByDay(rows).get('2026-12-16').size).toBe(0)
  })

  it('dwell 3초 + game_error인 vid는 첫 화면 이탈 short(다른 이벤트로 치지 않는다)', () => {
    const rows = [
      { hour: H, vid: 'v-broken', event: 'pageview', n: 1, dwell: 0 },
      { hour: H, vid: 'v-broken', event: 'game_error', n: 1, dwell: 0 },
      { hour: H, vid: 'v-broken', event: 'dwell', n: 1, dwell: 3 },
    ]
    expect(exitKind(entryStats(rows).get('v-broken'))).toBe('short')
  })
})

// #484 감시 퍼널 리마스터 3게임 — minesweeper(#874)·yahtzee(#873)·reversi(#675) (D-1204-05·D-1210-07).
// 오답 검사(카드): 배포 전(publicAt 이전) 이벤트가 퍼널에 섞이면 실패(publicAt 이전 행 0 테스트).
describe('#484 감시 퍼널 리마스터 3게임 — minesweeper·yahtzee·reversi (D-1204-05·D-1210-07)', () => {
  const AS_OF = Date.parse('2026-12-23T12:00:00Z')
  const EV = (slug, minute, event, vid, n = 1) => ({ minute, slug, event, vid, n })
  const MS = WATCH_SLUGS.find((w) => w.slug === 'minesweeper')
  const YH = WATCH_SLUGS.find((w) => w.slug === 'yahtzee')
  const RV = WATCH_SLUGS.find((w) => w.slug === 'reversi')
  const PREV = WATCH_SLUGS.slice(0, WATCH_SLUGS.indexOf(MS))

  it('WATCH_SLUGS 항목·publicAt(실제 deploy 성공 분 칸)·reversi 열/해설·#467 fence-garden null 유지', () => {
    expect(MS).toEqual({
      slug: 'minesweeper',
      start: 'view',
      publicAt: '2026-12-21T16:08:00Z',
      cols: ['view', 'win', 'lose', 'share_copy'],
    })
    expect(YH).toEqual({
      slug: 'yahtzee',
      start: 'view',
      publicAt: '2026-12-21T15:11:00Z',
      cols: ['view', 'finish', 'lb_submit', 'share_copy'],
    })
    expect(RV).toEqual({
      slug: 'reversi',
      start: 'view',
      publicAt: '2026-12-15T12:18:00Z',
      cols: ['view', 'win', 'lose', 'rv_diff_*', 'rv_end_*', 'share_copy'],
      note: REVERSI_TIE_NOTE,
    })
    expect(REVERSI_TIE_NOTE).toContain('tie')
    expect(REVERSI_TIE_NOTE).toContain('lose')
    expect(REVERSI_TIE_NOTE).toContain('rv_end_*')
    // 3게임 모두 END_EVENTS(win·lose·draw·finish)를 그대로 쓰고, AE blob 20자 상한 안이다
    for (const w of [MS, YH, RV]) {
      expect(w.end).toBeUndefined()
      expect(w.publicAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/)
      for (const c of w.cols) expect(c.length).toBeLessThanOrEqual(20)
    }
    // #467 fence-garden publicAt: null은 #403 머지·배포 전까지 건드리지 않는다
    expect(WATCH_SLUGS.find((w) => w.slug === 'fence-garden')?.publicAt).toBeNull()
  })

  it('오답 검사: 배포 전(publicAt 1분 앞) 이벤트는 3게임 모두 퍼널 0(beforePublic으로만), 배포 분 정각부터 집계', () => {
    const cases = [
      { slug: 'minesweeper', pre: '2026-12-21 16:07:00', at: '2026-12-21 16:08:00', endEv: 'win', day: '2026-12-21' },
      { slug: 'yahtzee', pre: '2026-12-21 15:10:00', at: '2026-12-21 15:11:00', endEv: 'finish', day: '2026-12-21' },
      { slug: 'reversi', pre: '2026-12-15 12:17:00', at: '2026-12-15 12:18:00', endEv: 'lose', day: '2026-12-15' },
    ]
    for (const c of cases) {
      // 배포 전 이벤트만 있으면 퍼널 일별 행 0(beforePublic에만 기록)
      const preOnly = [EV(c.slug, c.pre, 'view', 'v-pre', 2), EV(c.slug, c.pre, c.endEv, 'v-pre', 1)]
      const fPre = funnelBySlug(preOnly, { asOf: AS_OF }).find((x) => x.slug === c.slug)
      expect(fPre.days, c.slug).toEqual([])
      expect(fPre.beforePublic, c.slug).toEqual({ vids: 1, events: 3 })

      // 배포 전 1분 + 배포 분 정각: 배포 전 vid는 빠지고 정각 vid만 집계
      const mixed = [...preOnly, EV(c.slug, c.at, 'view', 'v-post'), EV(c.slug, c.at, c.endEv, 'v-post')]
      const fMix = funnelBySlug(mixed, { asOf: AS_OF }).find((x) => x.slug === c.slug)
      expect(fMix.beforePublic, c.slug).toEqual({ vids: 1, events: 3 })
      expect(fMix.days.map((d) => d.day), c.slug).toEqual([c.day])
      expect(fMix.days[0].counts.view, c.slug).toBe(1)
      expect(fMix.days[0].counts[c.endEv], c.slug).toBe(1)
      expect(fMix.days[0].done, c.slug).toEqual({ num: 1, den: 1 })
    }
  })

  it('reversi rv_diff_*·rv_end_* 접두 distinct vid 집계 + tie lose 혼입 해설 1줄 출력 + vid 원값 0', () => {
    const rows = [
      EV('reversi', '2026-12-16 01:00:00', 'view', 'v-r1'),
      EV('reversi', '2026-12-16 01:01:00', 'rv_diff_easy', 'v-r1'),
      EV('reversi', '2026-12-16 01:02:00', 'rv_diff_hard', 'v-r1'), // 같은 사람 2회 → 1명
      EV('reversi', '2026-12-16 01:05:00', 'rv_end_hard_w', 'v-r1'),
      EV('reversi', '2026-12-16 01:05:00', 'win', 'v-r1'),
      EV('reversi', '2026-12-16 02:00:00', 'view', 'v-r2'),
      EV('reversi', '2026-12-16 02:04:00', 'rv_end_easy_d', 'v-r2'),
      EV('reversi', '2026-12-16 02:04:00', 'lose', 'v-r2'), // tie도 lose에 섞임
      EV('reversi', '2026-12-16 02:06:00', 'rv_diff_', 'v-bad'), // 접두 자체(값 없음) → 안 센다
      EV('reversi', '2026-12-16 02:06:00', 'rv_end_', 'v-bad'),
    ]
    const funnels = funnelBySlug(rows, { asOf: AS_OF })
    const rv = funnels.find((x) => x.slug === 'reversi')
    const d16 = rv.days.find((x) => x.day === '2026-12-16')
    expect(d16.counts).toEqual({ view: 2, win: 1, lose: 1, 'rv_diff_*': 1, 'rv_end_*': 2, share_copy: 0 })
    expect(d16.done).toEqual({ num: 2, den: 2 })
    const md = formatFunnel(funnels, { asOf: AS_OF })
    const block = md.slice(md.indexOf('**reversi**'))
    expect(block).toContain('**reversi** — 공개 2026-12-15 12:18 UTC, 공개 전 제외 0명/0')
    expect(block).toContain(`- ${REVERSI_TIE_NOTE}`)
    expect(block).toContain('2/2 (100%, 표본 부족)')
    expect(md).not.toMatch(/v-r1|v-r2|v-bad/)
  })

  it('분모 <30 표본 부족 · >=30 백분율만 출력(yahtzee finish·lb_submit, minesweeper win·lose)', () => {
    const rows = []
    for (let i = 1; i <= 30; i++) {
      const v = `v-yh-${i}`
      rows.push(EV('yahtzee', '2026-12-22 01:00:00', 'view', v))
      if (i <= 15) rows.push(EV('yahtzee', '2026-12-22 01:10:00', 'finish', v))
      if (i <= 6) rows.push(EV('yahtzee', '2026-12-22 01:11:00', 'lb_submit', v))
    }
    rows.push(EV('minesweeper', '2026-12-22 02:00:00', 'view', 'v-ms-1'))
    rows.push(EV('minesweeper', '2026-12-22 02:02:00', 'lose', 'v-ms-1'))
    const md = formatFunnel(funnelBySlug(rows, { asOf: AS_OF }), { asOf: AS_OF })
    const yhBlock = md.slice(md.indexOf('**yahtzee**'), md.indexOf('**reversi**'))
    const msBlock = md.slice(md.indexOf('**minesweeper**'), md.indexOf('**yahtzee**'))
    expect(yhBlock).toContain('| 2026-12-22 | 30 | 15 | 6 | 0 | 15/30 (50%) |')
    expect(yhBlock).not.toContain('표본 부족')
    expect(msBlock).toContain('| 2026-12-22 | 1 | 0 | 1 | 0 | 1/1 (100%, 표본 부족) |')
    expect(md).not.toMatch(/v-yh-|v-ms-/)
  })

  it('기존 8개 감시 게임 출력은 글자 그대로이고 리마스터 3게임 블록이 뒤에 붙는다', () => {
    const rows = [
      EV('sprout-sums', '2026-12-16 01:00:00', 'sprout_start', 'v-s'),
      EV('sprout-sums', '2026-12-16 01:05:00', 'win', 'v-s'),
      EV('minesweeper', '2026-12-22 01:00:00', 'view', 'v-m'),
      EV('yahtzee', '2026-12-22 01:00:00', 'view', 'v-y'),
      EV('reversi', '2026-12-16 01:00:00', 'view', 'v-r'),
    ]
    const prevMd = formatFunnel(funnelBySlug(rows, { asOf: AS_OF, watch: PREV }), { asOf: AS_OF })
    const allMd = formatFunnel(funnelBySlug(rows, { asOf: AS_OF }), { asOf: AS_OF })
    expect(allMd.startsWith(prevMd)).toBe(true)
    const tail = allMd.slice(prevMd.length)
    expect(tail).toMatch(/^\n+\*\*minesweeper\*\*[\s\S]*\*\*yahtzee\*\*[\s\S]*\*\*reversi\*\*/)
  })

  it('이벤트 이름 근거: 3게임 소스 코드가 해당 이벤트(recordResult·recordFinish·rv_diff_*·rv_end_*)를 발사한다', () => {
    const ms = readFileSync(new URL('../src/components/games/GameMinesweeper.tsx', import.meta.url), 'utf8')
    expect(ms).toContain("recordResult('minesweeper'")
    const yh = readFileSync(new URL('../src/components/games/GameYahtzee.tsx', import.meta.url), 'utf8')
    expect(yh).toContain('recordFinish(slug)')
    const rv = readFileSync(new URL('../src/components/games/GameReversi.tsx', import.meta.url), 'utf8')
    expect(rv).toContain('sendHit(\'reversi\', `rv_diff_${d}`)')
    expect(rv).toContain('sendHit(\'reversi\', `rv_end_${difficultyRef.current}_${outcomeOf(margin)}`)')
    expect(rv).toContain("recordResult(storageKey.replace(/^best:/, ''), { won: win === PLAYER })")
  })
})
