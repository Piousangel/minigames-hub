// daily-metrics.mjs 연결 오답 검사. #582 순위·#574 크롤 절은 D-1212-01 새 측정 동결(#645)로 호출을 뺐다(파일·단위 테스트는 보관).
// 오답 검사: 다시 연결하면 '꺼진 절' 단언(절 머리 0·순위/크롤 조회 0·마지막 줄 = 꺼진 절 안내)이 빨강 · 순위 조회가 500·네트워크
// 실패하는 가짜여도 출력이 글자 그대로(조회 자체가 없음) · 토큰 값 0.
// daily-metrics.mjs는 import하는 순간 실행되는 스크립트라 자식 프로세스로 돌리고, --import 미리 읽기로 전역 fetch·Date.now를 가짜로 바꾼다.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { unscoredRankSection } from './metrics-unscored-rank.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(HERE, 'daily-metrics.mjs')
const TOKEN = 'tok-SECRET-should-never-print'
const NOW = Date.UTC(2026, 11, 12, 0, 30)
const HEAD = '## 미점검 게임 14일 사람 수 순위 (#582, D-1210-01 ①)'
const CRAWL_HEAD = '크롤·유입(존, 7일, #574)'
const DISABLED_LINE = '_꺼진 절: 크롤·유입(#574)·미점검 게임 14일 순위(#582) — 비활성, D-1212-01 새 측정 동결(파일 보관)_'

// 순위 쿼리(14일 창)는 FAKE_RANK에 따라 성공·500·네트워크 실패·형식 오류. 나머지(D1·AE 7/8/2일·존·크롤)는 늘 같은 가짜 응답.
const PRELOAD = `
const mode = process.env.FAKE_RANK
const NOW = Number(process.env.FAKE_NOW)
Date.now = () => NOW
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const ROW = { n: 3, k: 'minesweeper', day: '2026-12-11', visitors: 5, slug: 'minesweeper', text: 'hi', created_at: NOW - 3600000 }
const VIEW = [
  ...['v1', 'v2', 'v3', 'v4'].map((vid) => ({ slug: 'connect-four', vid, n: 1 })),
  { slug: 'nonogram', vid: 'v5', n: 2 },
]
// #642 외부 사람: 표식 vid(90일) v-int · 15일 시간×vid×이벤트 행(사람 2 + 표식 1 + 1이벤트 1). FAKE_EXT=500이면 15일 조회 실패.
const EXT = [
  { hour: '2026-12-11 20:00:00', vid: 'v-h1', event: 'pageview', n: 1, dwell: 0 },
  { hour: '2026-12-11 20:00:00', vid: 'v-h1', event: 'win', n: 1, dwell: 0 },
  { hour: '2026-12-11 22:00:00', vid: 'v-h2', event: 'pageview', n: 1, dwell: 0 },
  { hour: '2026-12-11 22:00:00', vid: 'v-h2', event: 'dwell', n: 1, dwell: 42 },
  { hour: '2026-12-11 21:00:00', vid: 'v-int', event: 'pageview', n: 1, dwell: 0 },
  { hour: '2026-12-11 21:00:00', vid: 'v-int', event: 'win', n: 3, dwell: 0 },
  { hour: '2026-12-11 23:00:00', vid: 'v-one', event: 'pageview', n: 1, dwell: 0 },
]
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  const body = typeof init.body === 'string' ? init.body : ''
  if (u.includes('/d1/database/')) return json({ success: true, result: [{ results: [ROW] }] })
  if (u.includes('/analytics_engine/sql') && body.includes("INTERVAL '90' DAY")) return json({ data: [{ vid: 'v-int', n: 4 }] })
  if (u.includes('/analytics_engine/sql') && body.includes("INTERVAL '15' DAY")) {
    if (process.env.FAKE_EXT === '500') return new Response('internal error ${TOKEN}', { status: 500 })
    return json({ data: body.includes('MAX(double1)') ? EXT : [] })
  }
  if (u.includes('/analytics_engine/sql')) {
    if (body.includes("INTERVAL '14' DAY")) {
      process.stderr.write('UNEXPECTED #582 순위 조회\\n') // 꺼진 절(#645) — 부르면 stderr가 비지 않는다
      if (mode === 'throw') throw new TypeError('fetch failed')
      if (mode === '500') return new Response('internal error ${TOKEN}', { status: 500 })
      if (mode === 'badjson') return new Response('not json', { status: 200 })
      return json({ data: body.includes("blob1 = 'view'") ? VIEW : [] })
    }
    return json({ data: [{ event: 'view', slug: 'minesweeper', ref: 'x', tag: 't', n: 2 }] })
  }
  if (u.includes('/zones?name=')) return json({ success: true, errors: [], result: [{ id: 'zone-x' }] })
  if (u.endsWith('/graphql') && body.includes('httpRequestsAdaptiveGroups')) process.stderr.write('UNEXPECTED #574 크롤 조회\\n') // 꺼진 절(#645)
  if (u.endsWith('/graphql'))
    return json({
      data: { viewer: { zones: [{
        httpRequests1dGroups: [{ dimensions: { date: '2026-12-11' }, sum: { requests: 10, pageViews: 7 }, uniq: { uniques: 4 } }],
        settings: { httpRequestsAdaptiveGroups: { enabled: false } },
      }] } },
    })
  throw new Error('예상 밖 fetch ' + u)
}
`

let dir
let preloadUrl

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'dm-wire-'))
  const p = path.join(dir, 'preload.mjs')
  writeFileSync(p, PRELOAD)
  preloadUrl = pathToFileURL(p).href
})

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
})

function run(mode, script = SCRIPT, extra = {}) {
  const r = spawnSync(process.execPath, ['--import', preloadUrl, script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, CF_ACCOUNT_ID: 'acct-x', CF_API_TOKEN: TOKEN, FAKE_RANK: mode, FAKE_NOW: String(NOW), ...extra },
    timeout: 30_000,
  })
  return { status: r.status, out: r.stdout, err: r.stderr }
}

describe('daily-metrics.mjs 연결(자식 프로세스, 가짜 fetch)', () => {
  it('꺼진 절(#645): 순위·크롤 절 머리 0, 조회 0(stderr 빈), 마지막 줄 = 꺼진 절 안내, 앞 절 순서 그대로', () => {
    const { status, out, err } = run('ok')
    expect(status).toBe(0)
    expect(err).toBe('')
    expect(out).not.toContain(HEAD)
    expect(out).not.toContain(CRAWL_HEAD)
    // 기존 절 순서(문서화한 순서 그대로) — 존 트래픽이 마지막 측정 절, 그 뒤 꺼진 절 안내 1줄로 끝난다.
    const marks = ['# Quick MiniGames 지표', '방문자(UTC', '## 사용자 댓글', 'AE 이벤트 (7일)', '## 방문 분해 (AE, #390)', '존 트래픽 quickminigames.site', DISABLED_LINE]
    const at = marks.map((m) => out.indexOf(m))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(out.trimEnd().split('\n').at(-1)).toBe(DISABLED_LINE)
    expect(out.slice(out.indexOf('존 트래픽 quickminigames.site')).trimEnd().split('\n').slice(-3)).toEqual(['| 2026-12-11 | 4 | 7 | 10 |', '', DISABLED_LINE])
    expect(out).not.toContain(TOKEN)
  })

  it('#550 꽃담 첫 주 절: 감시 퍼널 다음·존 트래픽 앞, T 미기입이면 머리 + 측정 없음 1줄(새 AE 조회 0)', () => {
    const { status, out } = run('ok')
    expect(status).toBe(0)
    const head = '## 꽃담 첫 주 측정표·E3 (#550'
    const at = out.indexOf(head)
    expect(at).toBeGreaterThan(out.indexOf('### 감시 게임 vid 퍼널'))
    expect(at).toBeLessThan(out.indexOf('존 트래픽 quickminigames.site'))
    const sec = out.slice(at, out.indexOf('존 트래픽 quickminigames.site')).trim().split('\n').filter(Boolean)
    expect(sec).toHaveLength(2)
    expect(sec[1]).toMatch(/^측정 없음\(계측 미배포 — T 미기입/)
  })

  for (const mode of ['500', 'throw', 'badjson'])
    it(`순위 조회가 실패하는 가짜(${mode})여도 출력 글자 그대로 — 꺼진 절은 조회하지 않는다, exit 0, 토큰 0`, () => {
      const ok = run('ok')
      const bad = run(mode)
      expect(bad.status).toBe(0)
      expect(bad.err).toBe('')
      expect(bad.out).toBe(ok.out)
      expect(bad.out).not.toContain(TOKEN)
    })
})

describe('daily-metrics.mjs 외부 사람·GSC 줄(#642)', () => {
  const TABLE = '| 지표 | 24h | 7일 |\n|---|---:|---:|\n'
  it('맨 위 표 첫 줄 = 외부 사람 2·2, 아래 주간·일별·GSC 줄, 방문 분해도 같은 표식 vid 1명을 뺀다, vid 원값·토큰 0', () => {
    const { status, out, err } = run('ok')
    expect(status).toBe(0)
    expect(err).toBe('')
    expect(out).toContain(`${TABLE}| 외부 사람(#642) | 2 | 2 |\n| 점수 등록 | 3 | 3 |`)
    expect(out).toContain('주간 외부 사람(최근 7일 distinct, #642): 2명 · 직전 7일 0명 · 그중 2일 이상 온 사람 0명(재방문 보조, #236)')
    expect(out).toContain('12-11=2 · 오늘 12-12(진행 중)=0')
    expect(out).toContain('GSC 색인·노출(오너 입력, 주 1회): 오너 입력 없음 — docs/daily/seo/gsc.md에 한 줄')
    expect(out).toContain('- 7일 걸러진 vid: 전체 4명 → 표식(내부·qa·봇·게시 전 태그) −1 · 1이벤트뿐 −1 · 수동만(상호작용·dwell 문턱 없음) −0 → 외부 2명')
    expect(out.indexOf('GSC 색인·노출')).toBeLessThan(out.indexOf('방문자(UTC'))
    expect(out).toContain("- 내부 점검 제외: blob7='internal' 행 전부 + 90일 안 내부 표식·tag=qa·봇 UA vid 1명(그 vid의 모든 이벤트, #642)")
    expect(out).not.toMatch(/v-(h1|h2|int|one)/)
    expect(out).not.toContain(TOKEN)
  })

  it('15일 조회 실패 → 외부 사람 줄은 실패, D1 줄·방문자 절은 그대로, exit 0, 토큰 0', () => {
    const ok = run('ok')
    const bad = run('ok', SCRIPT, { FAKE_EXT: '500' })
    expect(bad.status).toBe(0)
    expect(bad.out).toMatch(/\| 외부 사람\(#642\) \| 실패 \| AE 500/)
    expect(bad.out).toContain('주간 외부 사람(#642): 측정 없음(AE 500')
    expect(bad.out).toContain('| 점수 등록 | 3 | 3 |')
    expect(bad.out.slice(bad.out.indexOf('방문자(UTC'))).toBe(ok.out.slice(ok.out.indexOf('방문자(UTC')))
    expect(bad.out).not.toContain(TOKEN)
  })
})

describe('unscoredRankSection(가짜 fetch) — throw 0, 실패는 1줄', () => {
  const LEDGER = `| slug | 상태 |\n|---|---|\n| connect-four | 미점검 |\n| nonogram | 미점검 |\n| minesweeper | 21 |\n`
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
  const fake = (handler) => {
    const calls = []
    const fn = async (url, init) => {
      calls.push({ url, sql: init?.body ?? '', auth: init?.headers?.authorization })
      return handler(init?.body ?? '')
    }
    fn.calls = calls
    return fn
  }
  const base = { accountId: 'acct-x', token: TOKEN, now: NOW, ledgerText: LEDGER, postedText: '[]' }

  it('성공: 절 머리·판정·순위표, 쿼리는 14일 창·대상 slug만, 토큰은 헤더에만', async () => {
    const f = fake((sql) => res(200, { data: sql.includes("blob1 = 'view'") ? [{ slug: 'nonogram', vid: 'a', n: 1 }] : [] }))
    const out = await unscoredRankSection({ ...base, fetchImpl: f })
    expect(out).toContain(HEAD)
    expect(out).toContain('| 1 | nonogram | 1 | 1 |')
    expect(out).toContain('| 2 | connect-four | 0 | 0 |')
    expect(out).not.toContain('minesweeper')
    expect(out).not.toContain(TOKEN)
    expect(f.calls).toHaveLength(3)
    expect(f.calls.every((c) => c.sql.includes("INTERVAL '14' DAY"))).toBe(true)
    expect(f.calls[2].sql).toContain("index1 IN ('connect-four', 'nonogram')")
    expect(f.calls.every((c) => c.auth === `Bearer ${TOKEN}` && c.url.includes('/accounts/acct-x/analytics_engine/sql'))).toBe(true)
  })

  it('자격 증명 없음 → 쿼리 0, 1줄', async () => {
    const f = fake(() => res(200, { data: [] }))
    const out = await unscoredRankSection({ ...base, token: '', fetchImpl: f })
    expect(out.trim().split('\n').filter(Boolean)).toEqual([HEAD, '측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)'])
    expect(f.calls).toHaveLength(0)
  })

  it('403 → 측정 없음(AE 403), 응답 본문·토큰 미출력', async () => {
    const out = await unscoredRankSection({ ...base, fetchImpl: fake(() => res(403, { errors: [{ message: `bad ${TOKEN}` }] })) })
    expect(out.trim().split('\n').filter(Boolean)).toEqual([HEAD, '측정 없음(AE 403)'])
  })

  it('예상 밖 예외(posted.json 깨짐)도 throw 대신 1줄', async () => {
    const out = await unscoredRankSection({ ...base, postedText: '{깨짐', fetchImpl: fake(() => res(200, { data: [] })) })
    expect(out.trim().split('\n').filter(Boolean)).toEqual([HEAD, '측정 없음(SyntaxError)'])
  })
})
