// #390 AE 분해 집계(scripts/metrics-breakdown.mjs) 오답 검사. 고정 표본 행 → 기대 집계값.
// '그럴듯하지만 틀린 결과' 두 가지를 떨어뜨린다: 같은 vid를 여러 번 세기, 자기 사이트 주소를 외부 유입으로 세기.
import { describe, expect, it } from 'vitest'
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
    const t = crossTab(rows, 2)
    expect(t.map((r) => r.slug)).toEqual(['2048', 'snake'])
    expect(t[1]).toEqual({ slug: 'snake', view: 10, win: 0, lose: 7, finish: 0, result_sheet: 0, lb_submit: 0, next: 3 })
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
