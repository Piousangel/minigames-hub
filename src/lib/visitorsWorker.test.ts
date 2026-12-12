import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { beforeEach, describe, expect, it } from 'vitest'
import worker from '../../worker/index'
import { resetVisitCache } from './visitors'

// 워커 전체(default export)를 진짜 SQLite(node:sqlite, Node 22.5+) 위에서 돌린다 — /api/hit 'pageview' → visit_days.
type Row = Record<string, unknown>
interface SqliteDb {
  exec(sql: string): void
  prepare(sql: string): { all(...v: unknown[]): Row[]; run(...v: unknown[]): { changes: number | bigint } }
}
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: new (p: string) => SqliteDb }

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function setup() {
  const raw = new DatabaseSync(':memory:')
  raw.exec(readFileSync(new URL('../../db/migrations/0002_visitors.sql', import.meta.url), 'utf8'))
  const stmt = (q: string, vals: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(q, v),
    all: async () => ({ results: raw.prepare(q).all(...vals) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(q).run(...vals).changes) } }),
  })
  const ae: { indexes?: string[]; blobs?: (string | null)[] }[] = []
  const env = {
    ASSETS: { fetch: async () => new Response('') },
    DB: { prepare: (q: string) => stmt(q), batch: async () => [] },
    ANALYTICS: { writeDataPoint: (p: { indexes?: string[]; blobs?: (string | null)[] }) => void ae.push(p) },
  }
  const pending: Promise<unknown>[] = []
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) }
  const hit = async (
    event: string,
    ip: string,
    headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' },
    extra: Record<string, unknown> = {},
  ) => {
    const res = await worker.fetch(
      new Request('https://quickminigames.site/api/hit', {
        method: 'POST',
        headers: { 'cf-connecting-ip': ip, 'user-agent': CHROME, ...headers },
        body: JSON.stringify({ slug: 'home', event, vid: 'v', ...extra }),
      }),
      env as never,
      ctx,
    )
    // waitUntil 안의 작업이 또 waitUntil을 걸 수 있다(정리) — 빌 때까지 기다린다
    while (pending.length) await pending.shift()
    return res.status
  }
  const count = () => Number(raw.prepare('SELECT COALESCE(SUM(visitors), 0) n FROM visit_days').all()[0].n)
  return { hit, count, ae }
}

beforeEach(() => resetVisitCache())

describe('워커 /api/hit → 오늘 방문자', () => {
  it("'pageview'만 센다 — 'view'·'dwell'은 세지 않는다, 응답은 늘 204", async () => {
    const { hit, count } = setup()
    expect(await hit('dwell', '203.0.113.1')).toBe(204)
    expect(await hit('view', '203.0.113.1')).toBe(204)
    expect(count()).toBe(0)
    expect(await hit('pageview', '203.0.113.1')).toBe(204)
    expect(await hit('pageview', '203.0.113.1')).toBe(204)
    expect(count()).toBe(1)
  })
  it('다른 사이트·헤더 없는 요청(curl)은 세지 않고, Origin이 같은 사이트면 센다', async () => {
    const { hit, count } = setup()
    await hit('pageview', '203.0.113.2', { 'sec-fetch-site': 'cross-site' })
    await hit('pageview', '203.0.113.3', {})
    await hit('pageview', '203.0.113.4', { origin: 'https://evil.example' })
    expect(count()).toBe(0)
    await hit('pageview', '203.0.113.5', { origin: 'https://quickminigames.site' })
    expect(count()).toBe(1)
  })
})

// #391 오답 검사: 내부 점검 표시가 붙은 pageview는 오늘 방문자(visit_days)를 늘리지 않고, AE에는 blob7='internal'로 남는다.
describe('내부 점검 표시 (#391)', () => {
  it('internal 표시 pageview는 visit_days를 늘리지 않는다 — 같은 IP의 사람 방문은 그대로 센다', async () => {
    const { hit, count } = setup()
    expect(await hit('pageview', '203.0.113.9', undefined, { internal: 1 })).toBe(204)
    expect(count()).toBe(0)
    await hit('pageview', '203.0.113.9')
    expect(count()).toBe(1)
  })
  it("AE에는 지우지 않고 blob7='internal'로 구분한다(blob6 로그인 칸은 비워 둔다), 표시 없으면 5칸 그대로", async () => {
    const { hit, ae } = setup()
    await hit('win', '203.0.113.10', undefined, { internal: 1 })
    await hit('win', '203.0.113.10')
    await hit('win', '203.0.113.10', undefined, { internal: 'yes' }) // 모양이 다르면 표시로 보지 않는다
    expect(ae.map((p) => p.blobs)).toEqual([
      ['win', 'XX', '', 'v', '', '', 'internal'],
      ['win', 'XX', '', 'v', ''],
      ['win', 'XX', '', 'v', ''],
    ])
  })
})

// #642 오답 검사: 봇·헤드리스 UA 비콘은 AE에 blob8='bot'으로 남고(blob7 'internal' 뜻은 그대로), 사람 UA는 5칸 그대로.
describe('봇 UA 표식 (#642)', () => {
  const HEADLESS = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36'
  it("봇 UA는 blob8='bot'(blob6·7 빈 칸), 내부+봇은 blob7 'internal'도 함께, 사람 UA는 그대로", async () => {
    const { hit, ae } = setup()
    const same = { 'sec-fetch-site': 'same-origin' }
    await hit('pageview', '203.0.113.20', { ...same, 'user-agent': HEADLESS })
    await hit('win', '203.0.113.20', { ...same, 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' }, { internal: 1 })
    await hit('pageview', '203.0.113.21', same)
    expect(ae.map((p) => p.blobs)).toEqual([
      ['pageview', 'XX', '', 'v', '', '', '', 'bot'],
      ['win', 'XX', '', 'v', '', '', 'internal', 'bot'],
      ['pageview', 'XX', '', 'v', ''],
    ])
  })
})
