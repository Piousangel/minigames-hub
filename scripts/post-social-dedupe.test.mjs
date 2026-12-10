// #345 게시 큐 14일 중복 검사 오답 검사(scripts/post-social-dedupe.mjs).
// '그럴듯하지만 틀린 결과': 같은 경로에 ?ref= 태그만 바꾼 두 번째 게시를 'posted'로 내보내는 것.
// 실사례: bluesky /snake 11-19 → /snake?ref=bluesky-snake 12-02(13일)가 통과했다(DECISIONS 12-09).
import { describe, expect, it } from 'vitest'
import { DEDUPE_DAYS, dedupeKey, isRecentDuplicate } from './post-social-dedupe.mjs'

const DAY = 86400e3
const NOW = Date.parse('2026-12-11T03:00:00.000Z')
const ago = (days) => new Date(NOW - days * DAY).toISOString()
const posted = (channel, url, daysAgo) => ({ id: `x#${daysAgo}`, channel, url, at: ago(daysAgo), status: 'posted' })
const SITE = 'https://quickminigames.site'

describe('dedupeKey — origin+pathname(쿼리·해시 제외)', () => {
  it('ref 등 쿼리와 해시를 뺀다', () => {
    expect(dedupeKey(`${SITE}/garden-turf?ref=threads-turf`)).toBe(`${SITE}/garden-turf`)
    expect(dedupeKey(`${SITE}/garden-turf?ref=threads-x&utm=1#top`)).toBe(`${SITE}/garden-turf`)
  })
  it('쿼리 없는 기존 원장 url은 그대로 일치한다', () => {
    expect(dedupeKey(`${SITE}/guides/battleship`)).toBe(`${SITE}/guides/battleship`)
  })
  it('URL로 못 읽는 값은 원문 그대로(예외 없이)', () => {
    expect(dedupeKey('not a url')).toBe('not a url')
  })
})

describe('isRecentDuplicate — 같은 채널·같은 경로 14일', () => {
  it('오답 검사: 같은 경로·다른 ref는 14일 안이면 중복', () => {
    const ledger = [posted('threads', `${SITE}/garden-turf?ref=threads-turf`, 1)]
    expect(isRecentDuplicate(ledger, { channel: 'threads', url: `${SITE}/garden-turf?ref=threads-x` }, NOW)).toBe(true)
  })

  it('오답 검사: 경로가 다르면 통과', () => {
    const ledger = [posted('threads', `${SITE}/garden-turf?ref=threads-turf`, 1)]
    expect(isRecentDuplicate(ledger, { channel: 'threads', url: `${SITE}/snake?ref=threads-snake` }, NOW)).toBe(false)
    // 앞부분이 같은 다른 경로도 통과(접두어 비교 아님)
    expect(isRecentDuplicate(ledger, { channel: 'threads', url: `${SITE}/garden-turf-daily?ref=threads-turf` }, NOW)).toBe(false)
  })

  it('오답 검사: 같은 run 두 건 — 첫 건이 posted로 원장에 들어가면 두 번째(다른 ref)는 중복', () => {
    const ledger = []
    const queue = [
      { channel: 'threads', url: `${SITE}/garden-turf?ref=threads-turf` },
      { channel: 'threads', url: `${SITE}/garden-turf?ref=threads-x` },
    ]
    const statuses = queue.map((p) => {
      if (isRecentDuplicate(ledger, p, NOW)) return 'skipped-recent-duplicate'
      ledger.push({ channel: p.channel, url: p.url, at: new Date(NOW).toISOString(), status: 'posted' })
      return 'posted'
    })
    expect(statuses).toEqual(['posted', 'skipped-recent-duplicate'])
  })

  it('기존 원장 호환: 쿼리 없는 기록 ↔ 태그 붙은 큐(실사례 /snake 13일)', () => {
    const ledger = [posted('bluesky', `${SITE}/snake`, 13)]
    expect(isRecentDuplicate(ledger, { channel: 'bluesky', url: `${SITE}/snake?ref=bluesky-snake` }, NOW)).toBe(true)
    expect(isRecentDuplicate(ledger, { channel: 'bluesky', url: `${SITE}/snake` }, NOW)).toBe(true)
  })

  it('14일이 지났거나, 다른 채널이거나, posted가 아니면 통과', () => {
    const url = `${SITE}/garden-turf?ref=threads-x`
    expect(isRecentDuplicate([posted('threads', `${SITE}/garden-turf`, DEDUPE_DAYS + 0.01)], { channel: 'threads', url }, NOW)).toBe(false)
    expect(isRecentDuplicate([posted('bluesky', `${SITE}/garden-turf?ref=bluesky-turf`, 1)], { channel: 'threads', url }, NOW)).toBe(false)
    const skipped = { ...posted('threads', `${SITE}/garden-turf?ref=threads-turf`, 1), status: 'skipped-no-credentials' }
    expect(isRecentDuplicate([skipped], { channel: 'threads', url }, NOW)).toBe(false)
  })

  it('url 없는 큐 항목은 중복 검사를 하지 않는다', () => {
    expect(isRecentDuplicate([posted('threads', `${SITE}/x`, 1)], { channel: 'threads' }, NOW)).toBe(false)
  })
})
