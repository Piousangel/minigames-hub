import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { entryTag, sendHit } from './hit'

/**
 * 회귀 테스트 — sendHit의 sendBeacon 미지원 폴백(fetch)에 .catch()가 없으면
 * async rejection이 try/catch를 우회해 unhandled rejection이 된다(원래 버그).
 * Node의 내장 navigator엔 sendBeacon이 없고, 상대 URL('/api/hit')로 fetch하면
 * undici가 항상 동기적으로 reject하므로(네트워크 I/O 없음) 이 환경에서 버그가
 * 그대로 재현된다 — gameStats.test.ts가 recordResult 경유로 우연히 이 경로를
 * 건드려 버그를 드러냈던 것과 같은 조건.
 */
describe('sendHit', () => {
  let originalSendBeacon: typeof navigator.sendBeacon | undefined

  beforeEach(() => {
    originalSendBeacon = navigator.sendBeacon
  })

  afterEach(() => {
    Object.defineProperty(navigator, 'sendBeacon', {
      value: originalSendBeacon,
      configurable: true,
      writable: true,
    })
    vi.unstubAllGlobals()
  })

  it('회귀: sendBeacon 미지원 + fetch 폴백 실패가 unhandled rejection을 만들지 않는다', async () => {
    Object.defineProperty(navigator, 'sendBeacon', {
      value: undefined,
      configurable: true,
      writable: true,
    })

    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)

    try {
      expect(() => sendHit('test-slug', 'view')).not.toThrow()
      // fetch의 reject가 흘러갈 마이크로태스크/타이머 시간을 준다.
      await new Promise((r) => setTimeout(r, 10))
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }

    expect(unhandled).toEqual([])
  })

  it('sendBeacon 지원 시 fetch가 아니라 sendBeacon을 사용한다', () => {
    const beacon = vi.fn().mockReturnValue(true)
    Object.defineProperty(navigator, 'sendBeacon', {
      value: beacon,
      configurable: true,
      writable: true,
    })
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    sendHit('test-slug', 'win')

    expect(beacon).toHaveBeenCalledTimes(1)
    expect(beacon.mock.calls[0][0]).toBe('/api/hit')
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('entryTag', () => {
  it('?ref 태그를 읽는다 — 메신저 링크(referrer 없음)도 잡히게', () => {
    expect(entryTag('?vs=1-2-abc&ref=share')).toBe('share')
    expect(entryTag('?ref=Share')).toBe('share')
    expect(entryTag('')).toBe('')
  })

  it('이상한 태그 값은 버린다', () => {
    expect(entryTag('?ref=<script>')).toBe('')
    expect(entryTag('?ref=' + 'x'.repeat(21))).toBe('')
  })
})

/** 브라우저 저장소 흉내(node 환경 — 전역 localStorage·sessionStorage가 없다). */
function memStore(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  } as Storage
}

/**
 * #391 오답 검사: 라이브 점검(`?ref=qa`)·내부 표시(`?internal=1`) 방문의 /api/hit에 internal 표시가 붙어야 한다.
 * main에서는 표시 없이 나가서(사람 방문과 구분 불가) 실패한다.
 */
describe('내부 점검 표시 (#391)', () => {
  let sent: Record<string, unknown>[]
  let url: URL
  const visit = (u: string) => {
    url = new URL(u)
  }

  beforeEach(() => {
    sent = []
    url = new URL('https://quickminigames.site/')
    vi.stubGlobal('localStorage', memStore())
    vi.stubGlobal('sessionStorage', memStore())
    vi.stubGlobal('location', {
      get search() {
        return url.search
      },
      get href() {
        return url.href
      },
    })
    vi.stubGlobal('history', {
      state: { keep: 1 },
      replaceState: vi.fn((_s: unknown, _t: string, next: string) => {
        url = new URL(next, url)
      }),
    })
    vi.stubGlobal('document', { referrer: '' })
    Object.defineProperty(navigator, 'sendBeacon', {
      value: vi.fn((_u: string, blob: Blob) => {
        void blob.text().then((t) => sent.push(JSON.parse(t)))
        return true
      }),
      configurable: true,
      writable: true,
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const flush = () => new Promise((r) => setTimeout(r, 0))

  it('?ref=qa로 연 방문은 태그 없는 win까지 internal 표시를 싣는다(같은 탭 세션)', async () => {
    visit('https://quickminigames.site/fence-garden?ref=qa')
    sendHit('fence-garden', 'pageview')
    visit('https://quickminigames.site/fence-garden') // 사이트 안 이동으로 쿼리가 사라져도
    sendHit('fence-garden', 'win')
    await flush()
    expect(sent.map((p) => [p.event, p.tag, p.internal])).toEqual([
      ['pageview', 'qa', 1],
      ['win', undefined, 1],
    ])
  })

  it('?internal=1은 기기에 남고(localStorage) URL에서 지운다, ?internal=0이 끈다', async () => {
    visit('https://quickminigames.site/snake?internal=1&ref=share')
    sendHit('snake', 'view')
    expect(url.search).toBe('?ref=share') // 밖으로 새는 링크 방지 — 다른 쿼리는 그대로
    expect(history.replaceState).toHaveBeenCalledWith({ keep: 1 }, '', '/snake?ref=share')
    sessionStorage.clear() // 새 탭
    visit('https://quickminigames.site/2048')
    sendHit('2048', 'view')
    visit('https://quickminigames.site/2048?internal=0')
    sendHit('2048', 'view')
    await flush()
    expect(sent.map((p) => p.internal)).toEqual([1, 1, undefined])
    expect(url.search).toBe('')
  })

  it('표시 없는 방문은 internal을 보내지 않는다(기존 페이로드 그대로)', async () => {
    visit('https://quickminigames.site/snake?ref=threads-snake')
    sendHit('snake', 'view')
    await flush()
    expect(sent).toEqual([{ slug: 'snake', event: 'view', vid: expect.any(String), tag: 'threads-snake' }])
  })

  it('#731 game_error는 오류 종류를 tag 칸에 싣는다(진입 이벤트가 아니라 ?ref 태그·referrer는 안 붙는다)', async () => {
    visit('https://quickminigames.site/2048?ref=threads-2048')
    sendHit('2048', 'game_error', undefined, 'ChunkLoadError')
    sendHit('2048', 'view', undefined, 'ignored') // 진입 이벤트는 ?ref 태그가 이긴다(기존 유입 집계 그대로)
    await flush()
    expect(sent).toEqual([
      { slug: '2048', event: 'game_error', vid: expect.any(String), tag: 'ChunkLoadError' },
      { slug: '2048', event: 'view', vid: expect.any(String), tag: 'threads-2048' },
    ])
  })

  it('저장소가 막혀도 그 URL의 표시는 지킨다', async () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
    vi.stubGlobal('localStorage', broken)
    vi.stubGlobal('sessionStorage', broken)
    visit('https://quickminigames.site/snake?ref=qa')
    sendHit('snake', 'view')
    await flush()
    expect(sent[0].internal).toBe(1)
  })
})
